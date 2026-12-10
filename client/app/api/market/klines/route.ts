import { NextRequest, NextResponse } from 'next/server';
import {
  INSTRUMENT_MAP,
  type TimeframeKey,
  getTimeframeMeta,
  parseBinanceKlines,
  parseYahooChartCandles,
} from '@/lib/markets';
import { marketCache } from '@server/cache/redis';
import { createCdnJsonResponse } from '@server/cdn/headers';

export async function GET(req: NextRequest) {
  const symbolParam = (req.nextUrl.searchParams.get('symbol') || 'NIFTY50').toUpperCase();
  const intervalParam = (req.nextUrl.searchParams.get('interval') || '1m') as TimeframeKey;
  const limitParam = Math.min(
    300,
    Math.max(30, Number(req.nextUrl.searchParams.get('limit') || 200))
  );

  const inst = INSTRUMENT_MAP[symbolParam];
  if (!inst) {
    return NextResponse.json({ error: `Unknown market symbol: ${symbolParam}` }, { status: 400 });
  }

  const tfMeta = getTimeframeMeta(intervalParam);
  const cacheKey = `zapline:klines:${inst.symbol}:${tfMeta.key}:${limitParam}`;
  const ttlMs = tfMeta.key === '1m' ? 3000 : tfMeta.key === '5m' ? 8000 : 15000;

  try {
    const result = await marketCache.getOrFetch(cacheKey, ttlMs, async () => {
      if (inst.category === 'index') {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?interval=${encodeURIComponent(
          tfMeta.yahooInterval
        )}&range=${encodeURIComponent(tfMeta.yahooRange)}`;
        const res = await fetch(url, {
          cache: 'no-store',
          headers: { 'User-Agent': 'Mozilla/5.0 ZaplineTerminal/1.0' },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          throw new Error(`NSE NIFTY 50 feed returned HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          chart?: {
            result?: Array<{
              meta?: { marketState?: string; regularMarketPrice?: number };
              timestamp?: number[];
              indicators?: {
                quote?: Array<{
                  open?: (number | null)[];
                  high?: (number | null)[];
                  low?: (number | null)[];
                  close?: (number | null)[];
                  volume?: (number | null)[];
                }>;
              };
            }>;
          };
        };

        const row = json.chart?.result?.[0];
        const aggregateHours = tfMeta.key === '4H' ? 4 : 1;
        const candles = parseYahooChartCandles(
          row?.timestamp,
          row?.indicators?.quote?.[0],
          aggregateHours
        );

        return {
          symbol: inst.symbol,
          interval: tfMeta.key,
          source: 'NSE / Yahoo Finance',
          marketState: row?.meta?.marketState ?? 'LIVE',
          candles: candles.slice(-limitParam),
        };
      }

      const url = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(
        inst.symbol
      )}&interval=${encodeURIComponent(tfMeta.binanceInterval)}&limit=${limitParam}`;

      const res = await fetch(url, {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`Binance klines returned HTTP ${res.status}`);
      }

      const raw = (await res.json()) as unknown[];
      const candles = parseBinanceKlines(raw);

      return {
        symbol: inst.symbol,
        interval: tfMeta.key,
        source: 'Binance Spot',
        marketState: 'OPEN_24_7',
        candles,
      };
    });

    const edgeSeconds = Math.max(2, Math.floor(ttlMs / 1000));
    return createCdnJsonResponse(
      req,
      result.data,
      {
        maxAge: 2,
        sMaxAge: edgeSeconds,
        staleWhileRevalidate: edgeSeconds * 4,
        cacheTag: `klines-${inst.symbol}-${tfMeta.key}`,
      },
      result.cacheLayer
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch live OHLCV candles' },
      { status: 502 }
    );
  }
}
