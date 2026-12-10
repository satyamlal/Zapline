import { NextRequest } from 'next/server';
import { MARKET_INSTRUMENTS } from '@/lib/markets';
import { createCdnJsonResponse } from '@server/cdn/headers';

export async function GET(req: NextRequest) {
  return createCdnJsonResponse(
    req,
    {
      service: 'zapline-market-feed',
      architecture: 'monorepo',
      count: MARKET_INSTRUMENTS.length,
      niftyCount: MARKET_INSTRUMENTS.filter((p) => p.category === 'index').length,
      cryptoCount: MARKET_INSTRUMENTS.filter((p) => p.category === 'crypto').length,
      endpoints: {
        tickers: '/api/market/tickers',
        klines: '/api/market/klines?symbol=BTCUSDT&interval=1m&limit=200',
        book: '/api/market/book?symbol=BTCUSDT',
      },
      instruments: MARKET_INSTRUMENTS,
    },
    { maxAge: 60, sMaxAge: 300, staleWhileRevalidate: 600, cacheTag: 'market-catalog' },
    'memory'
  );
}
