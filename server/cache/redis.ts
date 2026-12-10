import net from 'node:net';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

export interface CacheResult<T> {
  data: T;
  cacheLayer: 'redis' | 'memory' | 'origin';
  cachedAt: number;
}

/**
 * Encode a Redis command array in RESP2 wire format.
 */
export function encodeRespCommand(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const byteLen = Buffer.byteLength(arg, 'utf8');
    out += `$${byteLen}\r\n${arg}\r\n`;
  }
  return out;
}

/**
 * Parse a single RESP2 reply frame (Simple String, Bulk String, Integer, Null, or Error).
 */
export function parseRespReply(buf: Buffer): { done: boolean; value: string | null; error?: string } {
  if (buf.length < 3) return { done: false, value: null };
  const prefix = String.fromCharCode(buf[0]);
  const lineEnd = buf.indexOf('\r\n');
  if (lineEnd === -1) return { done: false, value: null };

  const header = buf.subarray(1, lineEnd).toString('utf8');
  if (prefix === '+') {
    return { done: true, value: header };
  }
  if (prefix === ':') {
    return { done: true, value: header };
  }
  if (prefix === '-') {
    return { done: true, value: null, error: header };
  }
  if (prefix === '$') {
    const len = Number.parseInt(header, 10);
    if (Number.isNaN(len) || len < 0) {
      return { done: true, value: null };
    }
    const payloadStart = lineEnd + 2;
    const payloadEnd = payloadStart + len;
    if (buf.length < payloadEnd + 2) {
      return { done: false, value: null };
    }
    return {
      done: true,
      value: buf.subarray(payloadStart, payloadEnd).toString('utf8'),
    };
  }
  return { done: true, value: null, error: 'Unsupported RESP frame' };
}

interface ParsedRedisConfig {
  host: string;
  port: number;
  password?: string;
}

function parseRedisUrl(rawUrl: string | undefined): ParsedRedisConfig | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'redis:' && u.protocol !== 'rediss:') return null;
    return {
      host: u.hostname || '127.0.0.1',
      port: u.port ? Number.parseInt(u.port, 10) : 6379,
      password: u.password ? decodeURIComponent(u.password) : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Distributed cache manager supporting Redis (RESP2 over TCP via REDIS_URL)
 * with an automatic bounded LRU in-memory TTL fallback when Redis is unavailable.
 */
export class MarketRedisCache {
  private readonly memory = new Map<string, MemoryEntry>();
  private readonly maxEntries: number;
  private redisDisabledUntil = 0;
  private readonly redisCooldownMs = 30_000;

  constructor(maxEntries = 400) {
    this.maxEntries = maxEntries;
  }

  private getConfig(): ParsedRedisConfig | null {
    return parseRedisUrl(process.env.REDIS_URL);
  }

  private executeRedisCommand(args: string[], timeoutMs = 450): Promise<string | null> {
    const cfg = this.getConfig();
    if (!cfg || Date.now() < this.redisDisabledUntil) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      let settled = false;
      let buffer: Buffer = Buffer.alloc(0);
      let awaitingAuth = Boolean(cfg.password);

      const finish = (val: string | null, markUnavailable = false) => {
        if (settled) return;
        settled = true;
        if (markUnavailable) {
          this.redisDisabledUntil = Date.now() + this.redisCooldownMs;
        }
        socket.destroy();
        resolve(val);
      };

      const socket = net.createConnection({ host: cfg.host, port: cfg.port });
      socket.setTimeout(timeoutMs);

      socket.on('connect', () => {
        if (awaitingAuth && cfg.password) {
          socket.write(encodeRespCommand(['AUTH', cfg.password]));
        } else {
          socket.write(encodeRespCommand(args));
        }
      });

      socket.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        const parsed = parseRespReply(buffer);
        if (!parsed.done) return;

        if (awaitingAuth) {
          awaitingAuth = false;
          buffer = Buffer.alloc(0);
          if (parsed.error) {
            finish(null, true);
            return;
          }
          socket.write(encodeRespCommand(args));
          return;
        }

        if (parsed.error) {
          finish(null, false);
          return;
        }
        finish(parsed.value, false);
      });

      socket.on('timeout', () => finish(null, true));
      socket.on('error', () => finish(null, true));
      socket.on('end', () => finish(null, false));
    });
  }

  private getMemory(key: string): string | null {
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memory.delete(key);
      return null;
    }
    // Refresh LRU order
    this.memory.delete(key);
    this.memory.set(key, entry);
    return entry.value;
  }

  private setMemory(key: string, value: string, ttlMs: number): void {
    if (this.memory.has(key)) {
      this.memory.delete(key);
    } else if (this.memory.size >= this.maxEntries) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey !== undefined) {
        this.memory.delete(oldestKey);
      }
    }
    this.memory.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async getJson<T>(key: string): Promise<{ value: T; layer: 'redis' | 'memory' } | null> {
    const redisRaw = await this.executeRedisCommand(['GET', key]);
    if (redisRaw !== null) {
      try {
        return { value: JSON.parse(redisRaw) as T, layer: 'redis' };
      } catch {
        // Ignore malformed Redis payload
      }
    }

    const memRaw = this.getMemory(key);
    if (memRaw !== null) {
      try {
        return { value: JSON.parse(memRaw) as T, layer: 'memory' };
      } catch {
        this.memory.delete(key);
      }
    }

    return null;
  }

  async setJson<T>(key: string, data: T, ttlMs: number): Promise<void> {
    const payload = JSON.stringify(data);
    this.setMemory(key, payload, ttlMs);
    await this.executeRedisCommand(['SET', key, payload, 'PX', String(Math.max(500, Math.round(ttlMs)))]);
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    await this.executeRedisCommand(['PUBLISH', channel, JSON.stringify(payload)]);
  }

  async getOrFetch<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>
  ): Promise<CacheResult<T>> {
    const hit = await this.getJson<{ data: T; cachedAt: number }>(key);
    if (hit) {
      return {
        data: hit.value.data,
        cacheLayer: hit.layer,
        cachedAt: hit.value.cachedAt,
      };
    }

    const fresh = await fetcher();
    const cachedAt = Date.now();
    await this.setJson(key, { data: fresh, cachedAt }, ttlMs);
    return {
      data: fresh,
      cacheLayer: 'origin',
      cachedAt,
    };
  }

  clearMemory(): void {
    this.memory.clear();
  }
}

declare global {
  var _zaplineMarketCache: MarketRedisCache | undefined;
}

export const marketCache = globalThis._zaplineMarketCache ?? new MarketRedisCache(400);
if (process.env.NODE_ENV !== 'production') {
  globalThis._zaplineMarketCache = marketCache;
}
