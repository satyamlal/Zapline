import { NextRequest, NextResponse } from 'next/server';
import {
  INSTRUMENT_MAP,
  type OrderBookLevel,
  type OrderBookSnapshot,
  type RecentTrade,
  parseYahooChartCandles,
} from '@/lib/markets';
import { marketCache } from '@server/cache/redis';
import { createCdnJsonResponse } from '@server/cdn/headers';

export async function GET(req: NextRequest) {
  const symbolParam = (req.nextUrl.searchParams.get('symbol') || 'BTCUSDT').toUpperCase();
  const inst = INSTRUMENT_MAP[symbolParam];
  if (!inst) {
    return NextResponse.json({ error: `Unknown market symbol: ${symbolParam}` }, { status: 400 });
  }

  const cacheKey = `zapline:book:${inst.symbol}`;
  const ttlMs = inst.category === 'index' ? 5000 : 1200;

  try {
    const result = await marketCache.getOrFetch(cacheKey, ttlMs, async () => {
      if (inst.category === 'index') {
        const url = 'https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?interval=1m&range=1d';
        const res = await fetch(url, {
          cache: 'no-store',
          headers: { 'User-Agent': 'Mozilla/5.0 ZaplineTerminal/1.0' },
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          throw new Error(`NSE feed HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          chart?: {
            result?: Array<{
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
        const bars = parseYahooChartCandles(row?.timestamp, row?.indicators?.quote?.[0], 1);
        const recentBars = bars.slice(-18).reverse();

        const trades: RecentTrade[] = recentBars.map((b) => ({
          id: `nse-${b.time}`,
          price: b.close,
          size: b.volume,
          side: b.close >= b.open ? 'buy' : 'sell',
          time: new Date(b.time * 1000).toLocaleTimeString('en-US', { hour12: false }),
          timestamp: b.time * 1000,
        }));

        const orderBook: OrderBookSnapshot = {
          asks: [],
          bids: [],
          spread: 0,
          spreadPct: 0,
          source: 'NSE / Yahoo Finance',
          note: 'NIFTY 50 is a composite benchmark index (no direct Level 2 exchange order book). Showing live NSE 1-minute index ticks below.',
        };

        return { orderBook, trades };
      }

      const [depthRes, tradesRes] = await Promise.all([
        fetch(
          `https://data-api.binance.vision/api/v3/depth?symbol=${encodeURIComponent(
            inst.symbol
          )}&limit=10`,
          { cache: 'no-store', signal: AbortSignal.timeout(7000) }
        ),
        fetch(
          `https://data-api.binance.vision/api/v3/trades?symbol=${encodeURIComponent(
            inst.symbol
          )}&limit=20`,
          { cache: 'no-store', signal: AbortSignal.timeout(7000) }
        ),
      ]);

      if (!depthRes.ok || !tradesRes.ok) {
        throw new Error(`Binance depth/trades error (${depthRes.status}/${tradesRes.status})`);
      }

      const depth = (await depthRes.json()) as {
        bids: [string, string][];
        asks: [string, string][];
      };
      const rawTrades = (await tradesRes.json()) as Array<{
        id: number;
        price: string;
        qty: string;
        time: number;
        isBuyerMaker: boolean;
      }>;

      let askCum = 0;
      const asks: OrderBookLevel[] = depth.asks.slice(0, 9).map(([p, q]) => {
        const size = Number(q);
        askCum += size;
        return { price: Number(p), size, total: Number(askCum.toFixed(4)) };
      });

      let bidCum = 0;
      const bids: OrderBookLevel[] = depth.bids.slice(0, 9).map(([p, q]) => {
        const size = Number(q);
        bidCum += size;
        return { price: Number(p), size, total: Number(bidCum.toFixed(4)) };
      });

      const bestAsk = asks[0]?.price ?? 0;
      const bestBid = bids[0]?.price ?? 0;
      const spread = Math.max(0, bestAsk - bestBid);
      const mid = (bestAsk + bestBid) / 2;

      const orderBook: OrderBookSnapshot = {
        asks: asks.reverse(),
        bids,
        spread,
        spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
        source: 'Binance Spot Depth',
      };

      const trades: RecentTrade[] = rawTrades
        .slice()
        .reverse()
        .map((t) => ({
          id: String(t.id),
          price: Number(t.price),
          size: Number(t.qty),
          side: t.isBuyerMaker ? 'sell' : 'buy',
          time: new Date(t.time).toLocaleTimeString('en-US', { hour12: false }),
          timestamp: t.time,
        }));

      return { orderBook, trades };
    });

    return createCdnJsonResponse(
      req,
      result.data,
      {
        maxAge: 1,
        sMaxAge: 2,
        staleWhileRevalidate: 6,
        cacheTag: `book-${inst.symbol}`,
      },
      result.cacheLayer
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch live order book' },
      { status: 502 }
    );
  }
}
