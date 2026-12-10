'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Search, ArrowRight } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';

const FAQ_ITEMS = [
  {
    q: 'What markets can I chart and trade on Zapline?',
    a: 'Zapline includes the live NIFTY 50 equity index plus 50 distinct live cryptocurrency markets (BTC/USDT, ETH/USDT, SOL/USDT, XRP/USDT, AVAX/USDT, and 45 more). All 51 markets tick continuously and can be charted across 8 timeframes from 1s to 1W.',
  },
  {
    q: 'How does Zapline virtual currency (ZAP) paper trading work?',
    a: 'Every account starts with 100,000 virtual ZAP currency stored persistently in your browser. You can place Market, Limit, and Stop orders with 1x–20x leverage, attach Take Profit and Stop Loss levels, and top up or reset your virtual ZAP balance anytime from the Portfolio page.',
  },
  {
    q: 'Which TradingView-style chart drawing tools are included?',
    a: 'The left chart toolbar provides 12 interactive drawing tools: Crosshair, Trend Line, Horizontal Line, Vertical Line, Trend Ray, Parallel Channel, Fibonacci Retracement, Supply/Demand Box, Freehand Brush, Text Annotation, Price Range Measure, and Long/Short Risk-Reward Position boxes — plus OHLC Magnet Snap, color cycling, lock, hide/show, undo, and clear.',
  },
  {
    q: 'What happens when I right-click on the chart canvas?',
    a: 'Right-clicking anywhere on the chart opens a price-aware context menu anchored to the exact price coordinate you clicked. From there you can immediately stage a Buy Limit or Sell Limit order at that price, add a Horizontal Line, create a live Price Alert, copy the price, toggle Logarithmic scale, or reset the zoom view.',
  },
  {
    q: 'How do technical indicators and live candle timers work?',
    a: 'Use the Indicators menu in the terminal top bar to toggle SMA (20), EMA (50), Bollinger Bands (20,2), VWAP, Volume Histogram, RSI (14), and MACD (12,26,9). The right price axis and chart HUD display a real-time countdown timer showing the exact seconds remaining until the current candle closes and rolls over.',
  },
  {
    q: 'Where are the Rust and GoLang monorepo services located?',
    a: 'The monorepo includes the Next.js App Router frontend in app/ and components/, a deterministic price-time order matching engine in services/matching-engine-rust/, and a concurrent market tick feed service in services/market-feed-go/.',
  },
];

export default function FaqPage() {
  const [query, setQuery] = useState('');
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const filtered = FAQ_ITEMS.filter(
    (item) =>
      !query.trim() ||
      item.q.toLowerCase().includes(query.toLowerCase()) ||
      item.a.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-black text-[#f7f7f8]">
      <SiteHeader />

      <main className="mx-auto max-w-[900px] px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <h1 className="font-display text-4xl font-bold tracking-tight text-white">
            Frequently Asked Questions
          </h1>
          <p className="text-sm text-[#9c99a1]">
            Everything you need to know about Zapline charting tools, live ticks, NIFTY 50 & crypto
            feeds, and virtual ZAP paper trading.
          </p>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8b8988]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions about drawing tools, right-click, NIFTY 50, ZAP..."
            aria-label="Search FAQ"
            className="w-full rounded-xl border border-white/15 bg-[#0b0614] py-3 pl-10 pr-4 text-sm text-white placeholder-[#8b8988] focus:border-[#9312ff] focus:outline-none"
          />
        </div>

        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const expanded = openIdx === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-white/10 bg-[#090512] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(expanded ? null : idx)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white hover:bg-white/[0.02]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#a020ff] transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <div className="border-t border-white/[0.06] px-5 py-4 text-sm leading-relaxed text-[#a8a6ad]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-[#9312ff]/35 bg-[#0b0614] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Ready to test the charts?</h2>
            <p className="text-xs text-[#8b8988]">
              Open the live terminal with 100,000 virtual ZAP ready to deploy.
            </p>
          </div>
          <Link
            href="/trade"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110 whitespace-nowrap"
          >
            <span>Open Terminal</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </main>
    </div>
  );
}
