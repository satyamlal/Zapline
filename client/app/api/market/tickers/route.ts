import { NextRequest, NextResponse } from 'next/server';
import { CRYPTO_SYMBOLS, INSTRUMENT_MAP, type MarketTick } from '@/lib/markets';
import { marketCache } from '@server/cache/redis';
import { createCdnJsonResponse } from '@server/cdn/headers';

interface CachedTickersPayload {
  ticks: Record<string, MarketTick>;
  sources: { crypto: string; nifty: string };
}

const CACHE_KEY = 'zapline:market:tickers:v1';
const CACHE_TTL_MS = 1800;

async function fetchCryptoTickers(): Promise<Record<string, MarketTick>> {
  const encoded = encodeURIComponent(JSON.stringify(CRYPTO_SYMBOLS));
  const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encoded}`;
  const res = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Binance ticker error: HTTP ${res.status}`);
  }
  const rows = (await res.json()) as Array<{
    symbol: string;
    lastPrice: string;
    priceChangePercent: string;
    highPrice: string;
    lowPrice: string;
    quoteVolume: string;
    bidPrice?: string;
    askPrice?: string;
    closeTime?: number;
  }>;

  const now = Date.now();
  const out: Record<string, MarketTick> = {};
  for (const row of rows) {
    const inst = INSTRUMENT_MAP[row.symbol];
    if (!inst) continue;
    const price = Number(row.lastPrice);
    if (!Number.isFinite(price) || price <= 0) continue;
    out[row.symbol] = {
      symbol: row.symbol,
      price,
      change24h: Number(Number(row.priceChangePercent).toFixed(2)),
      high24h: Number(row.highPrice),
      low24h: Number(row.lowPrice),
      volume24h: Number(row.quoteVolume),
      bidPrice: row.bidPrice ? Number(row.bidPrice) : undefined,
      askPrice: row.askPrice ? Number(row.askPrice) : undefined,
      lastTickDir: 'flat',
      source: 'Binance Spot',
      updatedAt: row.closeTime || now,
    };
  }
  return out;
}

async function fetchNiftyTicker(): Promise<MarketTick> {
  const url = 'https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?interval=1m&range=1d';
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'User-Agent': 'Mozilla/5.0 ZaplineTerminal/1.0' },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Yahoo Finance NIFTY 50 error: HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          regularMarketVolume?: number;
          regularMarketTime?: number;
        };
      }>;
    };
  };

  const meta = json.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;
  if (!meta || typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    throw new Error('Yahoo Finance returned invalid NIFTY 50 price');
  }

  const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
  const change24h = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;

  return {
    symbol: 'NIFTY50',
    price,
    change24h,
    high24h: meta.regularMarketDayHigh ?? price,
    low24h: meta.regularMarketDayLow ?? price,
    volume24h: meta.regularMarketVolume ?? 0,
    lastTickDir: 'flat',
    source: 'NSE / Yahoo Finance',
    updatedAt: meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const result = await marketCache.getOrFetch<CachedTickersPayload>(
      CACHE_KEY,
      CACHE_TTL_MS,
      async () => {
        const [cryptoResult, niftyResult] = await Promise.allSettled([
          fetchCryptoTickers(),
          fetchNiftyTicker(),
        ]);

        const merged: Record<string, MarketTick> = {};
        let cryptoSource = 'Unavailable';
        let niftySource = 'Unavailable';

        if (niftyResult.status === 'fulfilled') {
          merged['NIFTY50'] = niftyResult.value;
          niftySource = 'NSE / Yahoo Finance';
        }
        if (cryptoResult.status === 'fulfilled') {
          Object.assign(merged, cryptoResult.value);
          cryptoSource = 'Binance Spot';
        }

        if (Object.keys(merged).length === 0) {
          throw new Error('Unable to reach live exchange market feeds.');
        }

        // Publish snapshot to Redis pub/sub channel if Redis is active
        void marketCache.publish('zapline:ticks:stream', {
          count: Object.keys(merged).length,
          timestamp: Date.now(),
        });

        return {
          ticks: merged,
          sources: { crypto: cryptoSource, nifty: niftySource },
        };
      }
    );

    return createCdnJsonResponse(
      req,
      {
        ticks: result.data.ticks,
        sources: result.data.sources,
        count: Object.keys(result.data.ticks).length,
        cached: result.cacheLayer !== 'origin',
        cacheLayer: result.cacheLayer,
        timestamp: result.cachedAt,
      },
      { maxAge: 1, sMaxAge: 2, staleWhileRevalidate: 8, cacheTag: 'market-tickers' },
      result.cacheLayer
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Live market feed error' },
      { status: 502 }
    );
  }
}
