import React from 'react';
import Link from 'next/link';
import {
  Zap,
  LineChart,
  Layers,
  Shield,
  MousePointerClick,
  Cpu,
  ArrowRight,
} from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';

const CAPABILITIES = [
  {
    num: '01',
    title: 'NIFTY 50 & 50 Live Crypto Feeds',
    desc: 'Track the flagship NIFTY 50 equity benchmark alongside 50 distinct digital asset pairs with continuous tick updates, OHLCV rollovers, and synchronized bar countdown timers.',
    icon: <LineChart className="h-5 w-5 text-[#a020ff]" />,
  },
  {
    num: '02',
    title: '12 TradingView-Style Charting Tools',
    desc: 'Crosshair, Trend Line, Horizontal & Vertical Lines, Trend Ray, Parallel Channel, Fibonacci Retracement, Supply/Demand Boxes, Freehand Brush, Text Notes, Price Measure, and Risk-Reward Position boxes.',
    icon: <Layers className="h-5 w-5 text-[#a020ff]" />,
  },
  {
    num: '03',
    title: 'Right-Click Price Action Context Menu',
    desc: 'Right-click directly on any price coordinate on the chart canvas to stage Limit Buy/Sell tickets, anchor Horizontal Lines, create live Price Alerts, toggle Log scale, or reset the view.',
    icon: <MousePointerClick className="h-5 w-5 text-[#a020ff]" />,
  },
  {
    num: '04',
    title: 'Polyglot Monorepo Architecture',
    desc: 'Designed around a Next.js App Router trading frontend, a Rust deterministic price-time order matching engine (services/matching-engine-rust), and a Go concurrent market tick hub (services/market-feed-go).',
    icon: <Cpu className="h-5 w-5 text-[#a020ff]" />,
  },
  {
    num: '05',
    title: 'Risk-Free Virtual ZAP Paper Trading',
    desc: 'Start with 100,000 virtual ZAP currency, test up to 20x leverage, attach automated Take Profit and Stop Loss rules, and monitor live unrealized P&L across every open position.',
    icon: <Shield className="h-5 w-5 text-[#a020ff]" />,
  },
  {
    num: '06',
    title: 'Sub-Second Execution UX',
    desc: 'Keyboard shortcuts for every drawing tool, OHLC Magnet Snap, technical indicator overlays (SMA, EMA, Bollinger Bands, VWAP, RSI, MACD), and persistent local portfolio storage.',
    icon: <Zap className="h-5 w-5 text-[#a020ff]" />,
  },
];

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-black text-[#f7f7f8]">
      <SiteHeader />

      <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-12 space-y-14">
        {/* Hero intro */}
        <section className="max-w-3xl space-y-4">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]">
            Built for active chartists and rapid execution.
          </h1>
          <p className="text-base text-[#9c99a1] leading-relaxed">
            Zapline combines institutional-grade technical charting with zero-friction virtual ZAP
            paper trading across NIFTY 50 and 50 live crypto markets.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/trade"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-6 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(147,18,255,0.5)] hover:brightness-110 transition-all"
            >
              <span>Launch Trading Terminal</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/markets"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0e0718] px-6 py-3 text-sm font-semibold text-white hover:border-[#9312ff]"
            >
              Explore All 51 Markets
            </Link>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CAPABILITIES.map((cap) => (
            <article
              key={cap.num}
              className="rounded-2xl border border-white/10 bg-[#090512] p-6 flex flex-col justify-between gap-4 hover:border-[#9312ff]/45 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-xs font-semibold text-[#8b8988]">
                    {cap.num}.
                  </span>
                  {cap.icon}
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-white">{cap.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#9c99a1]">{cap.desc}</p>
              </div>
            </article>
          ))}
        </section>

        {/* Benchmark Comparison Table */}
        <section className="rounded-2xl border border-[#9312ff]/35 bg-[#0b0614] p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-white">
            Zapline Advantage at a Glance
          </h2>
          <p className="mt-1 text-sm text-[#8b8988]">
            Concrete architectural capabilities across charting, market data, and simulated execution.
          </p>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs text-[#8b8988]">
                <tr>
                  <th className="py-3 pr-4 font-medium">Capability</th>
                  <th className="py-3 px-4 font-medium">Zapline Terminal</th>
                  <th className="py-3 pl-4 font-medium">Traditional Web Charts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
                <tr>
                  <td className="py-3.5 pr-4 font-medium text-white">Live Market Coverage</td>
                  <td className="py-3.5 px-4 text-[#45b558] font-medium">
                    NIFTY 50 + 50 Live Crypto Charts
                  </td>
                  <td className="py-3.5 pl-4 text-[#8b8988]">Fragmented equity & crypto silos</td>
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-medium text-white">Drawing Suite</td>
                  <td className="py-3.5 px-4 text-[#45b558] font-medium">
                    12 interactive tools + Magnet Snap + R:R boxes
                  </td>
                  <td className="py-3.5 pl-4 text-[#8b8988]">Basic line overlays</td>
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-medium text-white">Right-Click Execution</td>
                  <td className="py-3.5 px-4 text-[#45b558] font-medium">
                    Direct Limit Orders, H-Lines & Price Alerts
                  </td>
                  <td className="py-3.5 pl-4 text-[#8b8988]">Manual form typing</td>
                </tr>
                <tr>
                  <td className="py-3.5 pr-4 font-medium text-white">Paper Trading Currency</td>
                  <td className="py-3.5 px-4 text-[#45b558] font-medium">
                    100,000 Virtual ZAP with 1x–20x leverage & TP/SL
                  </td>
                  <td className="py-3.5 pl-4 text-[#8b8988]">Delayed simulation fills</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
