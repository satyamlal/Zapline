'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Star, ArrowUpDown, ArrowUpRight, RefreshCw } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { useTrading } from '@/components/TradingProvider';
import { MARKET_INSTRUMENTS, formatPrice, formatCompact } from '@/lib/markets';

function Range24hBar({
  price,
  low,
  high,
  positive,
}: {
  price: number;
  low: number;
  high: number;
  positive: boolean;
}) {
  const span = Math.max(1e-9, high - low);
  const pct = Math.max(4, Math.min(96, ((price - low) / span) * 100));
  return (
    <div className="w-24">
      <div className="relative h-1.5 w-full rounded-full bg-white/10">
        <div
          className={`h-full rounded-full ${positive ? 'bg-[#45b558]' : 'bg-[#f03b2a]'}`}
          style={{ width: `${pct}%` }}
        />
        <span
          className="absolute top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full bg-white border border-black"
          style={{ left: `calc(${pct}% - 5px)` }}
        />
      </div>
    </div>
  );
}

type SortKey = 'default' | 'price' | 'change24h' | 'volume24h';

export default function MarketsPage() {
  const { ticks, isLoadingTicks, feedError, refreshTicks, favorites, toggleFavorite } = useTrading();
  const [category, setCategory] = useState<'all' | 'index' | 'crypto' | 'saved'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [sortDesc, setSortDesc] = useState(true);

  const handleSort = (key: SortKey) => {
    if (sortBy === key) setSortDesc((v) => !v);
    else {
      setSortBy(key);
      setSortDesc(true);
    }
  };

  const rows = useMemo(() => {
    const filtered = MARKET_INSTRUMENTS.filter((inst) => {
      if (category === 'index' && inst.category !== 'index') return false;
      if (category === 'crypto' && inst.category !== 'crypto') return false;
      if (category === 'saved' && !favorites.includes(inst.symbol)) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          inst.displaySymbol.toLowerCase().includes(q) ||
          inst.name.toLowerCase().includes(q) ||
          inst.sector.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (sortBy === 'default') return filtered;
    return [...filtered].sort((a, b) => {
      const ta = ticks[a.symbol];
      const tb = ticks[b.symbol];
      const va =
        sortBy === 'price'
          ? ta?.price ?? 0
          : sortBy === 'change24h'
          ? ta?.change24h ?? 0
          : ta?.volume24h ?? 0;
      const vb =
        sortBy === 'price'
          ? tb?.price ?? 0
          : sortBy === 'change24h'
          ? tb?.change24h ?? 0
          : tb?.volume24h ?? 0;
      return sortDesc ? vb - va : va - vb;
    });
  }, [category, query, sortBy, sortDesc, ticks, favorites]);

  const niftyTick = ticks['NIFTY50'];

  return (
    <div className="min-h-screen bg-black text-[#f7f7f8]">
      <SiteHeader />

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 py-8 space-y-8">
        {/* Header & Featured NIFTY 50 Banner */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Live Markets Explorer
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[#8b8988]">
              Real-time exchange market feeds covering the NSE NIFTY 50 benchmark index and 50
              actively trading Binance Spot crypto pairs. Select any market to open live charts.
            </p>
          </div>

          <Link
            href="/trade?symbol=NIFTY50"
            className="flex items-center justify-between gap-6 rounded-2xl border border-[#9312ff]/45 bg-[#0e0718] px-5 py-4 hover:border-[#a020ff] transition-colors"
          >
            <div>
              <div className="text-xs text-[#b774ff] font-medium">NSE Benchmark Index</div>
              <div className="mt-0.5 font-display text-xl font-bold text-white">NIFTY 50</div>
            </div>
            <div className="text-right font-mono-tabular">
              <div className="text-lg font-bold text-white">
                {niftyTick ? formatPrice(niftyTick.price, 2) : 'Loading...'}
              </div>
              <div
                className={`text-xs font-semibold ${
                  !niftyTick
                    ? 'text-[#8b8988]'
                    : niftyTick.change24h >= 0
                    ? 'text-[#45b558]'
                    : 'text-[#f03b2a]'
                }`}
              >
                {niftyTick
                  ? `${niftyTick.change24h >= 0 ? '+' : ''}${niftyTick.change24h.toFixed(2)}%`
                  : 'NSE / Yahoo Finance'}
              </div>
            </div>
          </Link>
        </div>

        {feedError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-xl border border-[#f03b2a]/50 bg-[#190909] px-4 py-3 text-xs text-[#ffb0a8]"
          >
            <span>Live market feed warning: {feedError}</span>
            <button
              type="button"
              onClick={() => void refreshTicks()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-white hover:bg-white/10"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#0b0614] p-1 w-fit">
            {(
              [
                { id: 'all', label: 'All Markets (51)' },
                { id: 'index', label: 'NIFTY 50 (1)' },
                { id: 'crypto', label: 'Crypto (50)' },
                { id: 'saved', label: `Favorites (${favorites.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  category === tab.id
                    ? 'bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] text-white'
                    : 'text-[#8b8988] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8b8988]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ticker, name, or sector..."
              aria-label="Search markets"
              className="w-full rounded-xl border border-white/15 bg-[#0b0614] py-2 pl-9 pr-3 text-xs text-white placeholder-[#8b8988] focus:border-[#9312ff] focus:outline-none"
            />
          </div>
        </div>

        {/* High-Density Real-Time Markets Table */}
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#08040f]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[11px] text-[#8b8988]">
              <tr>
                <th className="px-4 py-3 font-medium w-10">#</th>
                <th className="px-4 py-3 font-medium">Instrument</th>
                <th className="px-4 py-3 font-medium">Sector</th>
                <th className="px-4 py-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    Live Price <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('change24h')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    24h Change <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium text-right hidden lg:table-cell">
                  24h Low / High
                </th>
                <th className="px-4 py-3 font-medium text-right hidden md:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort('volume24h')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    24h Volume <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium text-center hidden sm:table-cell">24h Range</th>
                <th className="px-4 py-3 font-medium text-right">Terminal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rows.map((inst, index) => {
                const tk = ticks[inst.symbol];
                const hasData = Boolean(tk && tk.price > 0);
                const chg = tk?.change24h ?? 0;
                const isFav = favorites.includes(inst.symbol);
                return (
                  <tr key={inst.symbol} className="hover:bg-white/[0.025] transition-colors">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(inst.symbol)}
                        aria-label={`Toggle favorite for ${inst.displaySymbol}`}
                        className={isFav ? 'text-[#f59e0b]' : 'text-[#524e59] hover:text-white'}
                      >
                        <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-[#f59e0b]' : ''}`} />
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-[11px] text-[#8b8988] w-5">
                          {index + 1}
                        </span>
                        <div>
                          <div className="font-semibold text-white">{inst.displaySymbol}</div>
                          <div className="text-[11px] text-[#8b8988]">{inst.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#8b8988]">{inst.sector}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-white">
                      {hasData ? (
                        formatPrice(tk.price, inst.decimals)
                      ) : isLoadingTicks ? (
                        <span className="text-[#8b8988]">...</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono-tabular font-semibold ${
                        !hasData
                          ? 'text-[#8b8988]'
                          : chg >= 0
                          ? 'text-[#45b558]'
                          : 'text-[#f03b2a]'
                      }`}
                    >
                      {hasData ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-[#8b8988] hidden lg:table-cell">
                      {hasData
                        ? `${formatPrice(tk.low24h, inst.decimals)} – ${formatPrice(
                            tk.high24h,
                            inst.decimals
                          )}`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-[#c9c7cc] hidden md:table-cell">
                      {hasData
                        ? inst.category === 'index'
                          ? tk.volume24h > 0
                            ? formatCompact(tk.volume24h)
                            : 'Index'
                          : `$${formatCompact(tk.volume24h)}`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <div className="flex justify-center">
                        {hasData ? (
                          <Range24hBar
                            price={tk.price}
                            low={tk.low24h}
                            high={tk.high24h}
                            positive={chg >= 0}
                          />
                        ) : (
                          <span className="text-[#8b8988]">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/trade?symbol=${inst.symbol}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#9312ff]/45 bg-[#9312ff]/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9312ff] transition-colors whitespace-nowrap"
                      >
                        <span>Trade</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
