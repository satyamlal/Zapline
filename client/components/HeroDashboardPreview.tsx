'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Zap,
  Settings,
  Search,
  LayoutDashboard,
  Crosshair,
  LogOut,
  Wallet,
  Users,
  Bell,
  Terminal,
  ShieldCheck,
  Calendar as CalendarIcon,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { useTrading } from './TradingProvider';
import { INSTRUMENT_MAP, formatPrice, formatCompact, type Candle } from '@/lib/markets';

const DASHBOARD_GLOW_PNG =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/e0e14572-12e1-4c08-b471-a21521844945.png';

const HERO_CHART_SYMBOLS = ['BTCUSDT', 'NIFTY50', 'ETHUSDT', 'SOLUSDT'] as const;
const HERO_WATCH_SYMBOLS = ['NIFTY50', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT'] as const;

type SidebarView = 'dashboard' | 'snipes' | 'wallets' | 'referral' | 'settings';

export function HeroDashboardPreview({
  isMobile,
  reducedMotion,
  minHeightPx,
}: {
  isMobile: boolean;
  reducedMotion: boolean;
  minHeightPx?: number;
}) {
  const { ticks, trading, metrics, toggleWalletConnection, pushToast } = useTrading();
  const [activeNav, setActiveNav] = useState<SidebarView>('dashboard');
  const [heroSymbol, setHeroSymbol] = useState<(typeof HERO_CHART_SYMBOLS)[number]>('BTCUSDT');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [glowImgFailed, setGlowImgFailed] = useState(false);

  // Real 1H OHLCV candles fetched from /api/market/klines for the hero preview chart
  const [heroCandles, setHeroCandles] = useState<Candle[]>([]);
  const [heroChartLoading, setHeroChartLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const loadHeroKlines = async () => {
      try {
        setHeroChartLoading(true);
        const res = await fetch(
          `/api/market/klines?symbol=${encodeURIComponent(heroSymbol)}&interval=1H&limit=36`,
          { cache: 'no-store', signal: controller.signal }
        );
        const data = (await res.json()) as { candles?: Candle[] };
        if (!active) return;
        if (res.ok && Array.isArray(data.candles)) {
          setHeroCandles(data.candles);
        }
        setHeroChartLoading(false);
      } catch {
        if (!active) return;
        setHeroChartLoading(false);
      }
    };
    void loadHeroKlines();
    return () => {
      active = false;
      controller.abort();
    };
  }, [heroSymbol]);

  const activeInstrument = INSTRUMENT_MAP[heroSymbol];
  const activeHeroTick = ticks[heroSymbol];
  const niftyTick = ticks['NIFTY50'];
  const btcTick = ticks['BTCUSDT'];

  // Build SVG path from strictly real exchange closes
  const chartW = 540;
  const chartH = 148;
  const chartSeries = useMemo(() => {
    if (heroCandles.length < 2) return null;
    const values = heroCandles.map((c) => c.close);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(1e-9, maxVal - minVal);
    const coords = heroCandles.map((c, i) => {
      const x = (i / (heroCandles.length - 1)) * chartW;
      const y = chartH - ((c.close - minVal) / span) * (chartH - 26) - 12;
      const dt = new Date(c.time * 1000);
      const label = dt.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      return { time: c.time, label, value: c.close, x, y };
    });
    const linePath = coords
      .map((c, i) => (i === 0 ? `M ${c.x.toFixed(1)} ${c.y.toFixed(1)}` : `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`))
      .join(' ');
    const areaPath = `${linePath} L ${chartW} ${chartH} L 0 ${chartH} Z`;
    return { coords, linePath, areaPath };
  }, [heroCandles]);

  const activePoint =
    chartSeries && chartSeries.coords.length > 0
      ? hoveredIdx !== null && chartSeries.coords[hoveredIdx]
        ? chartSeries.coords[hoveredIdx]
        : chartSeries.coords[chartSeries.coords.length - 1]
      : null;

  const primarySidebarItems: { id: SidebarView; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { id: 'snipes', label: 'Markets', icon: <Crosshair className="h-3.5 w-3.5" /> },
  ];

  const secondarySidebarItems: { id: SidebarView; label: string; icon: React.ReactNode }[] = [
    { id: 'wallets', label: 'Wallets', icon: <Wallet className="h-3.5 w-3.5" /> },
    { id: 'referral', label: 'Referral', icon: <Users className="h-3.5 w-3.5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-3.5 w-3.5" /> },
  ];

  const liveWatchRows = HERO_WATCH_SYMBOLS.map((sym) => ({
    inst: INSTRUMENT_MAP[sym],
    tick: ticks[sym],
  })).filter(
    (row) =>
      row.inst &&
      (!searchQuery.trim() ||
        row.inst.displaySymbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.inst.name.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Current real calendar month strip (no fake dates)
  const nowDate = useMemo(() => new Date(), []);
  const monthLabel = nowDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayDay = nowDate.getDate();

  const staggerProps = (delay: number) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <motion.div
      {...(reducedMotion
        ? {}
        : {
            initial: { opacity: 0, y: 36 },
            animate: { opacity: 1, y: 0 },
            transition: { duration: 0.72, delay: 0.52, ease: [0.16, 1, 0.3, 1] as const },
          })}
      className="relative w-full"
    >
      {/* Screen-blended dashboard glow strip above the panel */}
      <div className="pointer-events-none absolute -top-[42px] inset-x-0 flex justify-center overflow-visible">
        {!glowImgFailed && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={DASHBOARD_GLOW_PNG}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setGlowImgFailed(true)}
            className="h-[58px] w-full max-w-[1180px] object-cover mix-blend-screen opacity-95"
          />
        )}
        <div
          className="absolute bottom-[14px] h-[2px] w-[78%] rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(147,18,255,0) 0%, rgba(160,32,255,0.85) 25%, rgba(235,175,255,1) 50%, rgba(160,32,255,0.85) 75%, rgba(147,18,255,0) 100%)',
            boxShadow: '0 0 28px 6px rgba(147,18,255,0.65)',
          }}
        />
      </div>

      {/* Main Dark Glass Dashboard Frame (1204px wide on desktop stage) */}
      <div
        style={minHeightPx ? { minHeight: minHeightPx } : undefined}
        className={`relative overflow-hidden border border-[#9312ff]/40 bg-[#08050f]/94 backdrop-blur-xl shadow-[0_-12px_60px_rgba(147,18,255,0.22)] ${
          isMobile ? 'rounded-[14px]' : 'rounded-t-[14px] border-b-0'
        }`}
      >
        {/* Top glowing violet light line */}
        <div
          className="h-[1.5px] w-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(147,18,255,0.12) 0%, rgba(160,32,255,0.95) 35%, rgba(242,204,255,1) 50%, rgba(160,32,255,0.95) 65%, rgba(147,18,255,0.12) 100%)',
          }}
        />

        {/* Mobile Sidebar Chips Row */}
        {isMobile && (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-white/10 px-3.5 py-2.5">
            {[...primarySidebarItems, ...secondarySidebarItems].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activeNav === item.id
                    ? 'bg-[#9312ff]/25 text-white border border-[#9312ff]/50'
                    : 'bg-white/[0.04] text-[#8b8988] border border-white/10'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className={isMobile ? 'flex flex-col' : 'grid grid-cols-[224px_1fr] min-h-[430px]'}>
          {/* Desktop Sidebar */}
          {!isMobile && (
            <motion.aside
              {...staggerProps(0.64)}
              className="flex flex-col justify-between border-r border-white/[0.08] bg-[#0a0612]/95 p-4"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#a020ff] to-[#7a1cf8]">
                      <Zap className="h-3.5 w-3.5 text-white fill-white" />
                    </span>
                    <span className="font-display text-sm font-bold text-[#f7f7f8]">Zapline</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('settings')}
                    aria-label="Workspace settings"
                    className="rounded-md p-1 text-[#8b8988] hover:bg-white/5 hover:text-white transition-colors"
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8b8988]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search live markets"
                    aria-label="Search dashboard markets"
                    className="w-full rounded-lg border border-white/10 bg-white/[0.03] py-1.5 pl-8 pr-2.5 text-xs text-[#f7f7f8] placeholder-[#8b8988] focus:border-[#9312ff] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  {primarySidebarItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveNav(item.id)}
                      className={`flex w-full items-center gap-2.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                        activeNav === item.id
                          ? 'bg-gradient-to-r from-[#a020ff]/25 to-[#7a1cf8]/20 text-white border border-[#9312ff]/45 shadow-[0_0_16px_rgba(147,18,255,0.2)]'
                          : 'text-[#8b8988] hover:bg-white/[0.04] hover:text-[#f7f7f8]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={toggleWalletConnection}
                    className="flex w-full items-center gap-2.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#8b8988] hover:bg-white/[0.04] hover:text-[#f03b2a] transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{trading.walletConnected ? 'Disconnect' : 'Reconnect'}</span>
                  </button>
                </div>

                <div className="h-px bg-white/[0.07]" />

                <div className="space-y-1">
                  {secondarySidebarItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveNav(item.id)}
                      className={`flex w-full items-center gap-2.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        activeNav === item.id
                          ? 'bg-white/[0.09] text-white'
                          : 'text-[#8b8988] hover:bg-white/[0.04] hover:text-[#f7f7f8]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[#9312ff]/35 bg-gradient-to-br from-[#1b0b2e] via-[#120820] to-[#0a0514] p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f7f7f8]">
                  <Sparkles className="h-3.5 w-3.5 text-[#a020ff]" />
                  <span>Zapline Pro</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8b8988]">
                  Live NSE NIFTY 50 &amp; 50 real-time crypto charts.
                </p>
                <Link
                  href="/trade"
                  className="mt-2.5 inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-3.5 py-1 text-[11px] font-semibold text-white shadow-[0_0_16px_rgba(147,18,255,0.45)] hover:brightness-110 transition-all"
                >
                  Open Terminal
                </Link>
              </div>
            </motion.aside>
          )}

          {/* Right Main Area */}
          <div className="flex flex-col p-4 sm:p-5 gap-4">
            {/* Dashboard Top Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-3 min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#8b8988] min-w-0">
                <span className="font-medium text-[#f7f7f8] capitalize whitespace-nowrap">
                  {activeNav}
                </span>
                {!isMobile && (
                  <>
                    <span aria-hidden="true">·</span>
                    <Link
                      href="/trade"
                      className="inline-flex items-center gap-1 text-[#b774ff] hover:text-white transition-colors whitespace-nowrap"
                    >
                      <span>Open Live Terminal</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <Link
                  href="/trade"
                  aria-label="Open charting terminal"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-[#8b8988] hover:text-white hover:border-[#9312ff]/60 transition-colors"
                >
                  <Terminal className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    pushToast(
                      `Live market feed connected: ${Object.keys(ticks).length} real instruments streaming`,
                      'violet'
                    )
                  }
                  aria-label="Live feed status"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-[#8b8988] hover:text-white hover:border-[#9312ff]/60 transition-colors"
                >
                  <Bell className="h-3.5 w-3.5" />
                </button>
                <Link
                  href="/portfolio"
                  aria-label="Portfolio and wallet status"
                  className="hidden sm:flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-[#8b8988] hover:text-white hover:border-[#9312ff]/60 transition-colors"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                </Link>

                <div className="ml-0.5 flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] pl-1 pr-2.5 py-1">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#a020ff] to-[#7a1cf8] text-[10px] font-bold text-white">
                    AT
                  </span>
                  <div className="flex items-center gap-1 text-xs whitespace-nowrap">
                    <span className="font-medium text-[#f7f7f8]">Alex T.</span>
                    <span className="font-mono-tabular text-[10px] sm:text-[11px] text-[#8b8988]">
                      {trading.walletConnected ? (isMobile ? '0x3f…7e' : '0x3f4…9c7e') : 'Offline'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Body Grid: Left Real Market Cards + Real 1H Chart, Right Live Watchlist & Account Summary */}
            <div className={isMobile ? 'flex flex-col gap-4' : 'grid grid-cols-[1.35fr_0.95fr] gap-4 flex-1'}>
              {/* Left Column */}
              <div className="flex flex-col gap-4">
                {/* 2 Real-Time Benchmark Stat Cards */}
                <motion.div {...staggerProps(0.72)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setHeroSymbol('NIFTY50')}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      heroSymbol === 'NIFTY50'
                        ? 'border-[#9312ff]/60 bg-[#9312ff]/10'
                        : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#8b8988]">
                      <span>NIFTY 50 Index (NSE)</span>
                      <span className="text-[10px] text-[#b774ff]">Live</span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span
                        data-testid="hero-nifty-price"
                        className="font-display text-2xl font-bold tracking-tight text-[#f7f7f8] font-mono-tabular"
                      >
                        {niftyTick ? formatPrice(niftyTick.price, 2) : '—'}
                      </span>
                      <span
                        className={`font-mono-tabular text-xs font-semibold ${
                          !niftyTick
                            ? 'text-[#8b8988]'
                            : niftyTick.change24h >= 0
                            ? 'text-[#45b558]'
                            : 'text-[#f03b2a]'
                        }`}
                      >
                        {niftyTick
                          ? `${niftyTick.change24h >= 0 ? '+' : ''}${niftyTick.change24h.toFixed(2)}%`
                          : 'Syncing'}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHeroSymbol('BTCUSDT')}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      heroSymbol === 'BTCUSDT'
                        ? 'border-[#9312ff]/60 bg-[#9312ff]/10'
                        : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#8b8988]">
                      <span>BTC / USDT (Spot)</span>
                      <span className="text-[10px] text-[#b774ff]">Live</span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span
                        data-testid="hero-btc-price"
                        className="font-display text-2xl font-bold tracking-tight text-[#f7f7f8] font-mono-tabular"
                      >
                        {btcTick ? formatPrice(btcTick.price, 2) : '—'}
                      </span>
                      <span
                        className={`font-mono-tabular text-xs font-semibold ${
                          !btcTick
                            ? 'text-[#8b8988]'
                            : btcTick.change24h >= 0
                            ? 'text-[#45b558]'
                            : 'text-[#f03b2a]'
                        }`}
                      >
                        {btcTick
                          ? `${btcTick.change24h >= 0 ? '+' : ''}${btcTick.change24h.toFixed(2)}%`
                          : 'Syncing'}
                      </span>
                    </div>
                  </button>
                </motion.div>

                {/* Real Market Price Dynamics Chart (Live /api/market/klines 1H data) */}
                <motion.div
                  {...staggerProps(0.8)}
                  className="flex-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 flex flex-col justify-between"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div>
                      <div className="text-xs font-semibold text-[#f7f7f8]">
                        {activeNav === 'snipes'
                          ? 'Real-Time Market Feed Snapshot'
                          : `${activeInstrument?.displaySymbol ?? heroSymbol} · 1H Live Price Action`}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#8b8988]">
                        {activeNav === 'snipes'
                          ? 'Direct exchange prices across NIFTY 50 & crypto'
                          : activePoint
                          ? `${activePoint.label} · ${formatPrice(
                              activePoint.value,
                              activeInstrument?.decimals ?? 2
                            )}`
                          : 'Fetching real exchange candles...'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {HERO_CHART_SYMBOLS.map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => {
                            setActiveNav('dashboard');
                            setHeroSymbol(sym);
                          }}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-mono-tabular font-medium transition-colors ${
                            heroSymbol === sym && activeNav !== 'snipes'
                              ? 'bg-[#9312ff] text-white'
                              : 'bg-white/[0.04] text-[#8b8988] hover:text-white'
                          }`}
                        >
                          {sym === 'NIFTY50' ? 'NIFTY' : sym.replace('USDT', '')}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeNav === 'snipes' ? (
                    <div className="space-y-1.5 py-1">
                      {liveWatchRows.map(({ inst, tick }) => (
                        <Link
                          key={inst.symbol}
                          href={`/trade?symbol=${inst.symbol}`}
                          className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 text-xs hover:border-[#9312ff]/45 transition-colors"
                        >
                          <span className="font-medium text-[#f7f7f8]">{inst.displaySymbol}</span>
                          <span className="font-mono-tabular text-[#c9c7cc]">
                            {tick ? formatPrice(tick.price, inst.decimals) : '—'}
                          </span>
                          <span
                            className={`font-mono-tabular font-semibold ${
                              !tick
                                ? 'text-[#8b8988]'
                                : tick.change24h >= 0
                                ? 'text-[#45b558]'
                                : 'text-[#f03b2a]'
                            }`}
                          >
                            {tick ? `${tick.change24h >= 0 ? '+' : ''}${tick.change24h.toFixed(2)}%` : '—'}
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : heroChartLoading && !chartSeries ? (
                    <div className="flex h-[156px] items-center justify-center text-xs text-[#8b8988]">
                      Loading real {activeInstrument?.displaySymbol} candles...
                    </div>
                  ) : chartSeries ? (
                    <div className="relative w-full h-[156px]">
                      <svg
                        viewBox={`0 0 ${chartW} ${chartH}`}
                        className="h-full w-full overflow-visible"
                        role="img"
                        aria-label={`${activeInstrument?.displaySymbol} real-time violet price chart`}
                      >
                        <defs>
                          <linearGradient id="zapAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#9312ff" stopOpacity="0.48" />
                            <stop offset="100%" stopColor="#9312ff" stopOpacity="0.01" />
                          </linearGradient>
                        </defs>
                        {[0.25, 0.5, 0.75].map((r) => (
                          <line
                            key={r}
                            x1={0}
                            y1={chartH * r}
                            x2={chartW}
                            y2={chartH * r}
                            stroke="rgba(255,255,255,0.06)"
                            strokeDasharray="3 3"
                          />
                        ))}
                        <path d={chartSeries.areaPath} fill="url(#zapAreaGrad)" />
                        <path
                          d={chartSeries.linePath}
                          fill="none"
                          stroke="#a020ff"
                          strokeWidth={2.2}
                          strokeLinejoin="round"
                        />
                        {chartSeries.coords.map((pt, idx) => (
                          <circle
                            key={pt.time}
                            cx={pt.x}
                            cy={pt.y}
                            r={hoveredIdx === idx ? 4.5 : 2.2}
                            fill={hoveredIdx === idx ? '#ffffff' : '#a020ff'}
                            stroke="#9312ff"
                            strokeWidth={hoveredIdx === idx ? 2 : 0}
                            className="cursor-pointer transition-all"
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                          />
                        ))}
                      </svg>
                    </div>
                  ) : (
                    <div className="flex h-[156px] items-center justify-center text-xs text-[#8b8988]">
                      Awaiting real market feed...
                    </div>
                  )}
                </motion.div>
              </div>

              {/* Right Column: Live Session Calendar + Real Account & Market Telemetry */}
              <motion.div
                {...staggerProps(0.88)}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#f7f7f8]">
                      <CalendarIcon className="h-3.5 w-3.5 text-[#a020ff]" />
                      <span>{monthLabel}</span>
                    </div>
                    <span className="text-[11px] text-[#8b8988]">Live Session</span>
                  </div>

                  {/* Current 14-day calendar strip centered around today */}
                  <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-mono-tabular">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                      <div key={i} className="text-[#8b8988] pb-0.5">
                        {d}
                      </div>
                    ))}
                    {Array.from({ length: 14 }, (_, i) => {
                      const d = new Date(
                        nowDate.getFullYear(),
                        nowDate.getMonth(),
                        todayDay - 6 + i
                      );
                      const isToday = i === 6;
                      const isOtherMonth = d.getMonth() !== nowDate.getMonth();
                      return (
                        <div
                          key={d.toISOString().slice(0, 10)}
                          className={`rounded py-0.5 ${
                            isToday
                              ? 'bg-[#9312ff] text-white font-semibold'
                              : isOtherMonth
                              ? 'text-[#615d68] bg-white/[0.015]'
                              : 'text-[#c9c7cc] bg-white/[0.02]'
                          }`}
                        >
                          {d.getDate()}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Real Paper Account & Selected Market Stats */}
                <div className="space-y-2 border-t border-white/[0.07] pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#8b8988]">Virtual ZAP Equity</span>
                    <span className="font-mono-tabular font-semibold text-[#f7f7f8]">
                      {metrics.equity.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      ZAP
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8b8988]">24h Volume ({heroSymbol === 'NIFTY50' ? 'NIFTY' : heroSymbol.replace('USDT', '')})</span>
                    <span className="font-mono-tabular font-semibold text-[#f7f7f8]">
                      {activeHeroTick
                        ? heroSymbol === 'NIFTY50'
                          ? activeHeroTick.volume24h > 0
                            ? formatCompact(activeHeroTick.volume24h)
                            : 'NSE Index'
                          : `$${formatCompact(activeHeroTick.volume24h)}`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8b8988]">Live Markets Connected</span>
                    <span className="font-mono-tabular font-semibold text-[#45b558]">
                      {Object.keys(ticks).length} / 51
                    </span>
                  </div>
                </div>

                {/* Connected modules row (no real brands) */}
                <div className="flex items-center justify-between border-t border-white/[0.07] pt-3 text-xs">
                  <span className="text-[#8b8988]">Connected apps:</span>
                  <div className="flex items-center gap-1.5 font-medium text-[#f7f7f8]">
                    <Link href="/trade" className="hover:text-[#b774ff] transition-colors">
                      Charting
                    </Link>
                    <span className="text-[#8b8988]" aria-hidden="true">
                      ·
                    </span>
                    <Link href="/markets" className="hover:text-[#b774ff] transition-colors">
                      Terminals
                    </Link>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
