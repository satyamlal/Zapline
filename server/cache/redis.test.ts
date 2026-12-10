import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeRespCommand, parseRespReply, MarketRedisCache } from './redis';
import { buildCdnHeaders, computeWeakEtag } from '../cdn/headers';

test('RESP2 command encoder produces valid multi-bulk wire frames', () => {
  const frame = encodeRespCommand(['SET', 'zapline:tickers', '{"ok":true}', 'PX', '2000']);
  assert.equal(
    frame,
    '*5\r\n$3\r\nSET\r\n$15\r\nzapline:tickers\r\n$11\r\n{"ok":true}\r\n$2\r\nPX\r\n$4\r\n2000\r\n'
  );
});

test('RESP2 reply parser decodes simple strings, bulk strings, nulls, and errors', () => {
  assert.deepEqual(parseRespReply(Buffer.from('+OK\r\n')), { done: true, value: 'OK' });
  assert.deepEqual(parseRespReply(Buffer.from('$5\r\nhello\r\n')), { done: true, value: 'hello' });
  assert.deepEqual(parseRespReply(Buffer.from('$-1\r\n')), { done: true, value: null });
  assert.deepEqual(parseRespReply(Buffer.from('-ERR bad\r\n')), {
    done: true,
    value: null,
    error: 'ERR bad',
  });
  assert.equal(parseRespReply(Buffer.from('$10\r\nshort')).done, false);
});

test('MarketRedisCache caches origin responses in memory fallback with TTL and LRU eviction', async () => {
  const prevRedisUrl = process.env.REDIS_URL;
  delete process.env.REDIS_URL;
  try {
    const cache = new MarketRedisCache(2);
    let fetches = 0;

    const first = await cache.getOrFetch('k1', 5000, async () => {
      fetches += 1;
      return { price: 95000 };
    });
    assert.equal(first.cacheLayer, 'origin');
    assert.equal(first.data.price, 95000);
    assert.equal(fetches, 1);

    const second = await cache.getOrFetch('k1', 5000, async () => {
      fetches += 1;
      return { price: 99999 };
    });
    assert.equal(second.cacheLayer, 'memory');
    assert.equal(second.data.price, 95000);
    assert.equal(fetches, 1);

    // LRU eviction with maxEntries = 2
    await cache.setJson('k2', { n: 2 }, 5000);
    await cache.setJson('k3', { n: 3 }, 5000);
    const evicted = await cache.getJson('k1');
    assert.equal(evicted, null);
  } finally {
    if (prevRedisUrl !== undefined) process.env.REDIS_URL = prevRedisUrl;
  }
});

test('CDN headers include s-maxage, stale-while-revalidate, Vary, and deterministic weak ETag', () => {
  const etag1 = computeWeakEtag('{"symbol":"BTCUSDT","price":94000}');
  const etag2 = computeWeakEtag('{"symbol":"BTCUSDT","price":94000}');
  assert.equal(etag1, etag2);
  assert.ok(etag1.startsWith('W/"'));

  const headers = buildCdnHeaders(
    { maxAge: 1, sMaxAge: 3, staleWhileRevalidate: 15, cacheTag: 'market-tickers' },
    etag1,
    'redis'
  );
  assert.equal(headers['Cache-Control'], 'public, max-age=1, s-maxage=3, stale-while-revalidate=15');
  assert.equal(headers['CDN-Cache-Control'], 'public, max-age=3, stale-while-revalidate=15');
  assert.equal(headers['X-Zapline-Cache'], 'REDIS');
  assert.equal(headers['Cache-Tag'], 'market-tickers');
  assert.equal(headers['Vary'], 'Accept-Encoding');
});
