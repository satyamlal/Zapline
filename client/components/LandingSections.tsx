'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Zap,
  ArrowUpRight,
  Crosshair,
  MousePointerClick,
  Layers,
  Wallet,
  Cpu,
  Radio,
  ShieldCheck,
  ChevronDown,
  Copy,
  Check,
  TrendingUp,
  BarChart3,
  Clock,
} from 'lucide-react';
import { useTrading } from './TradingProvider';
import {
  MARKET_INSTRUMENTS,
  INSTRUMENT_MAP,
  formatPrice,
  formatCompact,
  applyLiveTickToCandles,
  getTimeframeSeconds,
  type Candle,
  type TimeframeKey,
} from '@/lib/markets';

const PULSE_CHART_SYMBOLS = ['NIFTY50', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT'] as const;
const PULSE_TIMEFRAMES: TimeframeKey[] = ['1m', '5m', '15m', '1H', '1D'];

const LANDING_FAQS = [
  {
    q: 'Are all prices, ticks, and candlestick charts real market data?',
    a: 'Yes. Every quote, 24h range, order book, and OHLCV candle is streamed directly from live public exchange feeds — NSE NIFTY 50 via Yahoo Finance and 50 active crypto pairs via Binance Spot REST & WebSocket streams. Zero simulated or random prices are used.',
  },
  {
    q: 'How does trading with virtual ZAP currency work?',
    a: 'Every trader starts with 100,000 virtual ZAP in their browser-persisted paper wallet. You can execute Market, Limit, and Stop orders across NIFTY 50 and all 50 crypto pairs with 1x–20x leverage, Take Profit, and Stop Loss triggers completely risk-free.',
  },
  {
    q: 'What TradingView charting tools are included?',
    a: 'Zapline includes 12 interactive drawing tools (Trendline, Horizontal/Vertical Lines, Ray, Parallel Channel, Fibonacci Retracement, Rectangle, Freehand Brush, Text Note, Measure Tool, and Long/Short Risk-Reward), OHLC magnet snap, 6 chart styles, 7 indicators, and a right-click price-action menu.',
  },
  {
    q: 'Why is the workspace structured with Next.js, Rust, and Go?',
    a: 'The monorepo pairs a reactive Next.js 15 App Router charting UI with a dedicated Rust order-matching engine service and a Go live market-feed aggregation service for deterministic low-latency execution.',
  },
];

function LivePreviewCandlestickCanvas({
  candles,
  decimals,
  isLoading,
}: {
  candles: Candle[];
  decimals: number;
  isLoading: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dims, setDims] = useState({ w: 680, h: 300 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setDims({
          w: Math.max(260, Math.floor(entry.contentRect.width)),
          h: Math.max(240, Math.floor(entry.contentRect.height)),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(dims.w * dpr);
    canvas.height = Math.floor(dims.h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07040d';
    ctx.fillRect(0, 0, dims.w, dims.h);

    if (candles.length === 0) return;

    const rightW = 76;
    const bottomH = 24;
    const plotW = dims.w - rightW;
    const plotH = dims.h - bottomH;

    const visible = candles.slice(-64);
    let minP = Infinity;
    let maxP = -Infinity;
    let maxVol = 1;
    for (const c of visible) {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (c.volume > maxVol) maxVol = c.volume;
    }
    const pad = Math.max(1e-6, (maxP - minP) * 0.12);
    minP = Math.max(1e-8, minP - pad);
    maxP = maxP + pad;

    const priceToY = (p: number) => plotH - ((p - minP) / Math.max(1e-9, maxP - minP)) * plotH;
    const stepX = plotW / Math.max(10, visible.length);
    const candleW = Math.max(2.5, Math.min(12, stepX * 0.64));

    // Horizontal grid & price axis (inset top/bottom so labels are never clipped)
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    const gridTop = 14;
    const gridBottom = plotH - 12;
    for (let i = 0; i <= 4; i++) {
      const y = Math.round(gridTop + ((gridBottom - gridTop) / 4) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(plotW, y);
      ctx.stroke();

      const priceVal = maxP - ((maxP - minP) * y) / plotH;
      ctx.fillStyle = '#8b8988';
      ctx.font = '10px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(priceVal, decimals), plotW + 8, y + 3.5);
    }

    // Volume bars + Candlesticks
    for (let i = 0; i < visible.length; i++) {
      const c = visible[i];
      const x = (i + 0.5) * stepX;
      const bull = c.close >= c.open;
      const color = bull ? '#45b558' : '#f03b2a';

      // Volume
      const vh = (c.volume / maxVol) * (plotH * 0.18);
      ctx.fillStyle = bull ? 'rgba(69,181,88,0.18)' : 'rgba(240,59,42,0.18)';
      ctx.fillRect(x - candleW / 2, plotH - vh, candleW, vh);

      // Wick
      const yH = priceToY(c.high);
      const yL = priceToY(c.low);
      const yO = priceToY(c.open);
      const yC = priceToY(c.close);

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, yH);
      ctx.lineTo(x, yL);
      ctx.stroke();

      // Body
      ctx.fillStyle = color;
      ctx.fillRect(x - candleW / 2, Math.min(yO, yC), candleW, Math.max(1.5, Math.abs(yC - yO)));
    }

    // Live price dashed line + badge
    const last = visible[visible.length - 1];
    if (last) {
      const yLast = priceToY(last.close);
      const liveColor = last.close >= last.open ? '#45b558' : '#f03b2a';
      ctx.save();
      ctx.strokeStyle = liveColor;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, yLast);
      ctx.lineTo(plotW, yLast);
      ctx.stroke();
      ctx.restore();

      const badgeY = Math.max(10, Math.min(plotH - 12, yLast));
      ctx.fillStyle = liveColor;
      ctx.fillRect(plotW + 1, badgeY - 9, rightW - 2, 18);
      ctx.fillStyle = '#05030a';
      ctx.font = '700 10px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(last.close, decimals), plotW + 6, badgeY + 3.5);
    }

    // Time labels along bottom axis
    const labelEvery = Math.max(6, Math.round(visible.length / 5));
    ctx.fillStyle = '#8b8988';
    ctx.font = '10px var(--font-mono), monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < visible.length; i += labelEvery) {
      const c = visible[i];
      const x = (i + 0.5) * stepX;
      const dt = new Date(c.time * 1000);
      const txt = dt.toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      });
      ctx.fillText(txt, x, dims.h - 7);
    }

    // Axis border lines
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.moveTo(plotW + 0.5, 0);
    ctx.lineTo(plotW + 0.5, dims.h);
    ctx.moveTo(0, plotH + 0.5);
    ctx.lineTo(dims.w, plotH + 0.5);
    ctx.stroke();
  }, [candles, decimals, dims]);

  return (
    <div ref={containerRef} className="relative h-[310px] w-full overflow-hidden rounded-xl border border-white/10 bg-[#07040d]">
      <canvas ref={canvasRef} className="block h-full w-full" />
      {isLoading && candles.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#07040d]/85 text-xs text-[#8b8988]">
          Loading real exchange OHLCV candles...
        </div>
      )}
    </div>
  );
}

export function LandingSections({ reducedMotion }: { reducedMotion: boolean }) {
  const { ticks, tickVersion, pushToast } = useTrading();

  // Section 3 state: Real-Time Market Pulse & Live Candlestick Chart
  const [pulseSymbol, setPulseSymbol] = useState<(typeof PULSE_CHART_SYMBOLS)[number]>('NIFTY50');
  const [pulseTf, setPulseTf] = useState<TimeframeKey>('5m');
  const [pulseFilter, setPulseFilter] = useState<'featured' | 'gainers' | 'volume'>('featured');
  const [pulseCandles, setPulseCandles] = useState<Candle[]>([]);
  const [pulseLoading, setPulseLoading] = useState(true);
  const [pulseSource, setPulseSource] = useState('');

  // Section 5 state: Advantage interactive tabs
  const [advantageTab, setAdvantageTab] = useState<'feeds' | 'charting' | 'monorepo'>('feeds');

  // Section 6 state: Referral + FAQ accordion
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [copiedRef, setCopiedRef] = useState(false);

  // Fetch real OHLCV candles for Section 3 interactive candlestick chart
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        setPulseLoading(true);
        const res = await fetch(
          `/api/market/klines?symbol=${encodeURIComponent(pulseSymbol)}&interval=${encodeURIComponent(
            pulseTf
          )}&limit=80`,
          { cache: 'no-store', signal: controller.signal }
        );
        const data = (await res.json()) as { candles?: Candle[]; source?: string };
        if (!active) return;
        if (res.ok && Array.isArray(data.candles)) {
          setPulseCandles(data.candles);
          setPulseSource(data.source || '');
        }
        setPulseLoading(false);
      } catch {
        if (!active) return;
        setPulseLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [pulseSymbol, pulseTf]);

  // Apply real live ticks onto Section 3 forming candle
  useEffect(() => {
    if (tickVersion === 0) return;
    const tk = ticks[pulseSymbol];
    const inst = INSTRUMENT_MAP[pulseSymbol];
    if (!tk || !inst || tk.price <= 0) return;

    const rafId = window.requestAnimationFrame(() => {
      setPulseCandles((prev) => {
        if (prev.length === 0) return prev;
        return applyLiveTickToCandles(
          prev,
          tk.price,
          getTimeframeSeconds(pulseTf),
          Math.floor(tk.updatedAt / 1000),
          inst.decimals,
          0
        );
      });
    });
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickVersion, pulseSymbol, pulseTf]);

  const pulseTableRows = useMemo(() => {
    const loaded = MARKET_INSTRUMENTS.filter((inst) => ticks[inst.symbol]?.price > 0);
    if (loaded.length === 0) return MARKET_INSTRUMENTS.slice(0, 7);

    if (pulseFilter === 'gainers') {
      return [...loaded]
        .sort((a, b) => (ticks[b.symbol]?.change24h ?? 0) - (ticks[a.symbol]?.change24h ?? 0))
        .slice(0, 7);
    }
    if (pulseFilter === 'volume') {
      return [...loaded]
        .sort((a, b) => (ticks[b.symbol]?.volume24h ?? 0) - (ticks[a.symbol]?.volume24h ?? 0))
        .slice(0, 7);
    }
    return loaded.slice(0, 7);
  }, [ticks, pulseFilter]);

  const selectedInst = INSTRUMENT_MAP[pulseSymbol] ?? MARKET_INSTRUMENTS[0];
  const selectedTick = ticks[pulseSymbol];
  const connectedCount = Object.keys(ticks).length;

  const reveal = (delay = 0) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 24 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.16 },
          transition: { duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  const handleCopyReferral = () => {
    navigator.clipboard?.writeText('https://zapline.trade/?ref=ZAPLINE-ALEX').catch(() => {});
    setCopiedRef(true);
    pushToast('Copied referral link to clipboard', 'violet');
    setTimeout(() => setCopiedRef(false), 2000);
  };

  return (
    <div className="relative z-10 bg-black text-[#f7f7f8]">
      {/* ===================================================================== */}
      {/* SECTION 3: LIVE REAL-TIME MARKET PULSE & INTERACTIVE CANDLE CHART     */}
      {/* ===================================================================== */}
      <section
        id="markets-pulse"
        data-landing-section="3"
        aria-label="Live Real-Time Markets"
        className="relative border-t border-white/10 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            {...reveal(0)}
            className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10"
          >
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b774ff]">
                Real Exchange Data · Zero Simulation
              </div>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
                Live NIFTY 50 &amp; 50 Crypto Markets
              </h2>
              <p className="mt-3 max-w-2xl text-sm sm:text-base text-[#8b8988]">
                Inspect genuine exchange candles and live order flow straight from NSE NIFTY 50 and
                Binance Spot public feeds before executing with virtual ZAP currency.
              </p>
            </div>
            <Link
              href="/markets"
              className="inline-flex items-center gap-2 self-start md:self-auto rounded-full border border-[#9312ff]/45 bg-[#9312ff]/12 px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9312ff] transition-colors whitespace-nowrap"
            >
              <span>Explore All 51 Markets</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6">
            {/* Left: Interactive Live Candlestick Chart Card */}
            <motion.div
              {...reveal(0.08)}
              className="rounded-2xl border border-[#9312ff]/30 bg-[#090512] p-5 flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {PULSE_CHART_SYMBOLS.map((sym) => {
                    const inst = INSTRUMENT_MAP[sym];
                    const active = pulseSymbol === sym;
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => setPulseSymbol(sym)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-all whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] text-white shadow-[0_0_16px_rgba(147,18,255,0.45)]'
                            : 'border border-white/10 bg-white/[0.03] text-[#a5a3a8] hover:text-white'
                        }`}
                      >
                        {inst?.displaySymbol ?? sym}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/50 p-0.5">
                  {PULSE_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setPulseTf(tf)}
                      className={`rounded-md px-2 py-1 text-[11px] font-mono-tabular font-medium transition-colors ${
                        pulseTf === tf ? 'bg-[#9312ff] text-white' : 'text-[#8b8988] hover:text-white'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Quote Strip */}
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-y border-white/[0.07] py-3">
                <div className="flex items-baseline gap-3 font-mono-tabular">
                  <span className="font-display text-2xl font-bold text-white">
                    {selectedTick ? formatPrice(selectedTick.price, selectedInst.decimals) : '—'}
                  </span>
                  <span
                    className={`text-sm font-semibold ${
                      !selectedTick
                        ? 'text-[#8b8988]'
                        : selectedTick.change24h >= 0
                        ? 'text-[#45b558]'
                        : 'text-[#f03b2a]'
                    }`}
                  >
                    {selectedTick
                      ? `${selectedTick.change24h >= 0 ? '+' : ''}${selectedTick.change24h.toFixed(2)}%`
                      : 'Loading'}
                  </span>
                  <span className="text-xs text-[#8b8988] hidden sm:inline">
                    {pulseSource || selectedTick?.source || 'Live Exchange Feed'}
                  </span>
                </div>

                <Link
                  href={`/trade?symbol=${pulseSymbol}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c86dff] hover:text-white transition-colors"
                >
                  <span>Open Full 12-Tool Chart</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <LivePreviewCandlestickCanvas
                candles={pulseCandles}
                decimals={selectedInst.decimals}
                isLoading={pulseLoading}
              />
            </motion.div>

            {/* Right: Live Movers & Market Table */}
            <motion.div
              {...reveal(0.14)}
              className="rounded-2xl border border-white/10 bg-[#08040f] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="font-display text-base font-bold text-white">Live Market Tape</h3>
                  <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/60 p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'featured', label: 'Featured' },
                        { id: 'gainers', label: 'Top Gainers' },
                        { id: 'volume', label: 'Volume' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPulseFilter(tab.id)}
                        className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                          pulseFilter === tab.id
                            ? 'bg-[#9312ff] text-white'
                            : 'text-[#8b8988] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-white/[0.06]">
                  {pulseTableRows.map((inst) => {
                    const tk = ticks[inst.symbol];
                    const hasData = Boolean(tk && tk.price > 0);
                    return (
                      <Link
                        key={inst.symbol}
                        href={`/trade?symbol=${inst.symbol}`}
                        className="flex items-center justify-between gap-3 py-3 hover:bg-white/[0.025] -mx-2 px-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-white">
                              {inst.displaySymbol}
                            </span>
                            <span className="text-[10px] text-[#8b8988]">{inst.sector}</span>
                          </div>
                          <div className="text-xs text-[#8b8988] truncate">{inst.name}</div>
                        </div>

                        <div className="text-right font-mono-tabular shrink-0">
                          <div className="text-sm font-semibold text-white">
                            {hasData ? formatPrice(tk.price, inst.decimals) : '—'}
                          </div>
                          <div
                            className={`text-xs font-medium ${
                              !hasData
                                ? 'text-[#8b8988]'
                                : tk.change24h >= 0
                                ? 'text-[#45b558]'
                                : 'text-[#f03b2a]'
                            }`}
                          >
                            {hasData
                              ? `${tk.change24h >= 0 ? '+' : ''}${tk.change24h.toFixed(2)}%`
                              : 'Syncing'}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[#8b8988]">
                <span>Streaming {connectedCount} / 51 live instruments</span>
                <Link href="/markets" className="font-semibold text-[#b774ff] hover:text-white">
                  View full table →
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4: CORE TRADING CAPABILITIES BENTO GRID                       */}
      {/* ===================================================================== */}
      <section
        id="features"
        data-landing-section="4"
        aria-label="Core Trading Capabilities"
        className="relative border-t border-white/10 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div {...reveal(0)} className="max-w-2xl mb-12">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b774ff]">
              Pro-Grade Charting Workspace
            </div>
            <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
              Built like a desktop trading desk, running in your browser.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#8b8988]">
              Every chart interaction—from Fibonacci retracements and OHLC magnet snapping to
              right-click limit order staging—is engineered for zero-friction precision.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Large Featured Bento Card */}
            <motion.div
              {...reveal(0.06)}
              className="lg:col-span-2 rounded-2xl border border-[#9312ff]/35 bg-gradient-to-br from-[#130821] via-[#0a0513] to-[#06030b] p-7 flex flex-col justify-between gap-6"
            >
              <div className="flex items-start justify-between gap-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#9312ff]/20 border border-[#9312ff]/40 text-[#c86dff]">
                  <Crosshair className="h-5 w-5" />
                </span>
                <span className="font-mono-tabular text-xs text-[#b774ff]">12 Interactive Tools</span>
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Full TradingView-Grade Drawing Suite
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#a8a6ad] max-w-xl">
                  Annotate NIFTY 50 and crypto price structure with Trendlines, Horizontal &amp;
                  Vertical S/R, Extended Rays, Parallel Channels, Fibonacci Retracements,
                  Supply/Demand Rectangles, Freehand Brush, Price Measure, and Long/Short R:R
                  templates—complete with OHLC Magnet Snap, Lock, Hide, and Undo.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-tabular text-[#c9c7cc]">
                {['Trendline [T]', 'Fib Retrace [F]', 'Long/Short [P]', 'Measure [M]'].map(
                  (tool) => (
                    <div
                      key={tool}
                      className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-center"
                    >
                      {tool}
                    </div>
                  )
                )}
              </div>
            </motion.div>

            {/* Right-Click Chart Execution */}
            <motion.div
              {...reveal(0.12)}
              className="rounded-2xl border border-white/10 bg-[#090512] p-7 flex flex-col justify-between gap-5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.05] border border-white/10 text-[#a020ff]">
                <MousePointerClick className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  Right-Click Price Action
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8b8988]">
                  Right-click anywhere on the canvas to stage Buy or Sell Limit orders at the exact
                  cursor price, drop Horizontal S/R levels, or arm live price alerts in one click.
                </p>
              </div>
              <Link
                href="/trade"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c86dff] hover:text-white"
              >
                Try right-click menu <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>

            {/* Technical Indicators & Chart Styles */}
            <motion.div
              {...reveal(0.16)}
              className="rounded-2xl border border-white/10 bg-[#090512] p-7 flex flex-col justify-between gap-5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.05] border border-white/10 text-[#45b558]">
                <BarChart3 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  6 Chart Styles &amp; 7 Indicators
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8b8988]">
                  Switch seamlessly between Candles, Hollow, Heikin Ashi, OHLC Bars, Line, and
                  Area. Layer SMA 20, EMA 50, Bollinger Bands, VWAP, Volume, RSI 14, and MACD.
                </p>
              </div>
            </motion.div>

            {/* Bar Countdown & Multi-Timeframe */}
            <motion.div
              {...reveal(0.2)}
              className="rounded-2xl border border-white/10 bg-[#090512] p-7 flex flex-col justify-between gap-5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.05] border border-white/10 text-[#38bdf8]">
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  8 Timeframes &amp; Live Bar Timer
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8b8988]">
                  Analyze micro-structure from 1s and 1m scalping intervals up to 4H, 1D, and 1W
                  macro candles, with a live synchronized bar-close countdown on the price axis.
                </p>
              </div>
            </motion.div>

            {/* Virtual ZAP Currency Paper Trading */}
            <motion.div
              {...reveal(0.24)}
              className="rounded-2xl border border-[#9312ff]/30 bg-[#0b0616] p-7 flex flex-col justify-between gap-5"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#9312ff]/20 border border-[#9312ff]/40 text-[#c86dff]">
                <Wallet className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  Risk-Free Virtual ZAP Wallet
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#8b8988]">
                  Trade live markets with 100,000 virtual ZAP, isolated margin up to 20x, automated
                  Take Profit &amp; Stop Loss triggers, and full mark-to-market P&amp;L tracking.
                </p>
              </div>
              <Link
                href="/portfolio"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c86dff] hover:text-white"
              >
                Inspect ZAP Portfolio <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 5: THE ZAPLINE ADVANTAGE & MONOREPO ARCHITECTURE              */}
      {/* ===================================================================== */}
      <section
        id="advantage"
        data-landing-section="5"
        aria-label="Zapline Advantage and Architecture"
        className="relative border-t border-white/10 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <motion.div
            {...reveal(0)}
            className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10"
          >
            <div className="max-w-xl">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b774ff]">
                The Zapline Advantage
              </div>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
                Engineered across Next.js, Rust, and Go.
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Architecture pillars"
              className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 rounded-full border border-white/10 bg-[#0b0614] p-1 w-fit shrink-0"
            >
              {(
                [
                  { id: 'feeds', label: 'Live Market Feeds', icon: <Radio className="h-3.5 w-3.5" /> },
                  { id: 'charting', label: 'Charting Engine', icon: <TrendingUp className="h-3.5 w-3.5" /> },
                  { id: 'monorepo', label: 'Monorepo Stack', icon: <Cpu className="h-3.5 w-3.5" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={advantageTab === tab.id}
                  onClick={() => setAdvantageTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    advantageTab === tab.id
                      ? 'bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] text-white shadow-[0_0_20px_rgba(147,18,255,0.45)]'
                      : 'text-[#8b8988] hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </motion.div>

          <motion.div
            {...reveal(0.08)}
            className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-6 items-stretch"
          >
            {/* Dynamic Pillar Narrative */}
            <div className="rounded-2xl border border-[#9312ff]/35 bg-[#090512] p-7 sm:p-9 flex flex-col justify-between gap-6">
              {advantageTab === 'feeds' && (
                <>
                  <div>
                    <div className="text-xs font-mono-tabular text-[#45b558]">
                      ACTIVE REAL STREAMS · {connectedCount} / 51 INSTRUMENTS
                    </div>
                    <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                      Direct Public Exchange Pipelines
                    </h3>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#a8a6ad]">
                      Zapline pulls genuine market quotes, 24h range telemetry, historical OHLCV
                      candles, and Level-2 order book depth straight from NSE NIFTY 50 and Binance
                      Spot. Browser WebSockets stream real sub-second crypto mini-tickers directly
                      into the active candle without synthetic drift.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-5 font-mono-tabular">
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Equity Index Feed</div>
                      <div className="mt-1 text-base font-bold text-white">NSE NIFTY 50</div>
                    </div>
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Crypto Spot Feed</div>
                      <div className="mt-1 text-base font-bold text-white">50 Active Pairs</div>
                    </div>
                  </div>
                </>
              )}

              {advantageTab === 'charting' && (
                <>
                  <div>
                    <div className="text-xs font-mono-tabular text-[#b774ff]">
                      HIGH-DPI HTML5 CANVAS PIPELINE
                    </div>
                    <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                      60 FPS Pan, Zoom &amp; Precision Annotations
                    </h3>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#a8a6ad]">
                      Our custom high-DPI chart renderer handles smooth wheel zoom, drag panning,
                      logarithmic scaling, live position entry lines, real-time indicator overlays,
                      and 12 drawing tools with keyboard shortcuts—all without third-party chart
                      bloat or frame drops.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5 font-mono-tabular">
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Drawing Tools</div>
                      <div className="mt-1 text-base font-bold text-white">12 Tools</div>
                    </div>
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Chart Styles</div>
                      <div className="mt-1 text-base font-bold text-white">6 Modes</div>
                    </div>
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Indicators</div>
                      <div className="mt-1 text-base font-bold text-white">7 Built-in</div>
                    </div>
                  </div>
                </>
              )}

              {advantageTab === 'monorepo' && (
                <>
                  <div>
                    <div className="text-xs font-mono-tabular text-[#38bdf8]">
                      POLYGLOT MONOREPO SERVICES
                    </div>
                    <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                      Next.js Frontend · Rust Matcher · Go Market Hub
                    </h3>
                    <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#a8a6ad]">
                      The repository separates concerns cleanly across three specialized runtimes:
                      Next.js 15 App Router powers the terminal UI and API proxy routes, Rust
                      implements deterministic price-time priority order matching, and Go handles
                      concurrent upstream exchange quote polling.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5 font-mono-tabular">
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Web Terminal</div>
                      <div className="mt-1 text-base font-bold text-white">Next.js 15</div>
                    </div>
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Order Engine</div>
                      <div className="mt-1 text-base font-bold text-white">Rust</div>
                    </div>
                    <div>
                      <div className="text-xs font-sans text-[#8b8988]">Feed Aggregator</div>
                      <div className="mt-1 text-base font-bold text-white">Go 1.22</div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Clean Feature Checklist Table */}
            <div className="rounded-2xl border border-white/10 bg-[#08040f] p-7 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Layers className="h-4 w-4 text-[#a020ff]" />
                  <span>Execution &amp; Data Guarantees</span>
                </div>
                <span className="text-xs text-[#45b558] font-medium">Verified Live</span>
              </div>

              <div className="space-y-3.5 text-sm">
                {[
                  {
                    label: 'NSE NIFTY 50 Real-Time OHLCV',
                    detail: '1m to 1W candles via Yahoo Finance NSE',
                  },
                  {
                    label: '50 Live Binance Spot Crypto Pairs',
                    detail: 'REST 24h stats + live WebSocket mini-tickers',
                  },
                  {
                    label: 'Real Level-2 Order Book Depth',
                    detail: 'Live bids, asks, spread & exchange trade tape',
                  },
                  {
                    label: 'Deterministic Virtual ZAP Paper Account',
                    detail: 'Market, Limit, Stop, TP/SL & instant margin accounting',
                  },
                  {
                    label: 'Zero Dummy Data Policy',
                    detail: 'Honest loading & retry states—never random numbers',
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-3 border-b border-white/[0.06] pb-3 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-[#a020ff] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-medium text-white">{row.label}</div>
                        <div className="text-xs text-[#8b8988]">{row.detail}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 6: REFERRAL REWARDS, FAQ ACCORDION & FINAL CTA                */}
      {/* ===================================================================== */}
      <section
        id="community"
        data-landing-section="6"
        aria-label="Referral Program, FAQ, and Launch CTA"
        className="relative border-t border-white/10 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-[0.95fr_1.15fr] gap-8 items-start">
            {/* Referral Program Card */}
            <motion.div
              {...reveal(0)}
              className="rounded-2xl border border-[#9312ff]/40 bg-gradient-to-b from-[#130822] to-[#08040f] p-7 space-y-6"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b774ff]">
                  Zapline Referral Network
                </div>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                  Invite traders. Earn virtual ZAP rebates.
                </h2>
                <p className="mt-2 text-sm text-[#8b8988]">
                  Share your desk invite link to unlock tier fee rebates and bonus paper-trading
                  ZAP allocations across NIFTY 50 and crypto competitions.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                {[
                  { tier: 'Tier 1', rebate: '15%' },
                  { tier: 'Tier 2', rebate: '25%' },
                  { tier: 'Tier 3', rebate: '35%' },
                ].map((t) => (
                  <div
                    key={t.tier}
                    className="rounded-xl border border-white/10 bg-black/50 p-3"
                  >
                    <div className="text-[11px] text-[#8b8988]">{t.tier}</div>
                    <div className="mt-1 font-display text-xl font-bold text-white font-mono-tabular">
                      {t.rebate}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-xs text-[#8b8988]">Your personal referral link</div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 truncate rounded-xl border border-white/15 bg-black/70 px-3.5 py-2.5 font-mono-tabular text-xs text-[#e8e6ec]">
                    https://zapline.trade/?ref=ZAPLINE-ALEX
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyReferral}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110 transition-all whitespace-nowrap shrink-0"
                  >
                    {copiedRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedRef ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <Link
                href="/referral"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c86dff] hover:text-white"
              >
                Open full referral dashboard <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>

            {/* Expandable FAQ Accordion */}
            <motion.div {...reveal(0.1)} className="space-y-3">
              <div className="mb-4">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b774ff]">
                  Frequently Asked Questions
                </div>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                  Everything you need to start trading.
                </h2>
              </div>

              {LANDING_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className={`rounded-2xl border transition-colors ${
                      isOpen
                        ? 'border-[#9312ff]/45 bg-[#0d0717]'
                        : 'border-white/10 bg-[#08040f]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#b774ff] transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm leading-relaxed text-[#a8a6ad]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </motion.div>
          </div>

          {/* Focused Royal Violet Final Conversion Strip */}
          <motion.div
            {...reveal(0.14)}
            className="relative overflow-hidden rounded-3xl border border-[#9312ff]/45 bg-gradient-to-r from-[#160728] via-[#0d0518] to-[#140724] p-8 sm:p-12 text-center"
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(147,18,255,0) 0%, rgba(160,32,255,0.95) 50%, rgba(147,18,255,0) 100%)',
              }}
            />
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
              Ready to chart live markets with Zapline?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm sm:text-base text-[#b4b2b8]">
              Open the full multi-asset trading terminal with 100,000 virtual ZAP, real NSE NIFTY
              50 and Binance Spot data, and 12 interactive drawing tools.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/trade"
                className="rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-8 py-3.5 text-sm font-semibold text-white shadow-[0_0_32px_rgba(147,18,255,0.55)] hover:brightness-110 transition-all whitespace-nowrap"
              >
                Launch Live Terminal
              </Link>
              <Link
                href="/markets"
                className="rounded-full border border-white/15 bg-black/50 px-8 py-3.5 text-sm font-semibold text-white hover:border-[#9312ff] transition-colors whitespace-nowrap"
              >
                Browse All 51 Markets
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 7: ROYAL VIOLET FOOTER                                        */}
      {/* ===================================================================== */}
      <footer
        data-landing-section="7"
        aria-label="Zapline Footer"
        className="border-t border-white/10 bg-[#05030a] py-14"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-10 border-b border-white/[0.08]">
            <div className="space-y-3">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#a020ff] to-[#7a1cf8] shadow-[0_0_18px_rgba(147,18,255,0.55)]">
                  <Zap className="h-4 w-4 text-white fill-white" />
                </span>
                <span className="font-display text-lg font-bold text-white">Zapline</span>
              </Link>
              <p className="text-xs leading-relaxed text-[#8b8988]">
                High-precision multi-asset charting and virtual ZAP paper-trading terminal powered
                by real-time public market feeds.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
                Trading Desk
              </h3>
              <ul className="space-y-2 text-xs text-[#8b8988]">
                <li>
                  <Link href="/trade?symbol=NIFTY50" className="hover:text-white transition-colors">
                    NIFTY 50 Live Chart
                  </Link>
                </li>
                <li>
                  <Link href="/trade?symbol=BTCUSDT" className="hover:text-white transition-colors">
                    BTC / USDT Terminal
                  </Link>
                </li>
                <li>
                  <Link href="/markets" className="hover:text-white transition-colors">
                    All 51 Live Markets
                  </Link>
                </li>
                <li>
                  <Link href="/portfolio" className="hover:text-white transition-colors">
                    Virtual ZAP Portfolio
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
                Platform
              </h3>
              <ul className="space-y-2 text-xs text-[#8b8988]">
                <li>
                  <Link href="/features" className="hover:text-white transition-colors">
                    Charting &amp; Architecture
                  </Link>
                </li>
                <li>
                  <Link href="/referral" className="hover:text-white transition-colors">
                    Referral Program
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="hover:text-white transition-colors">
                    Documentation &amp; FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
                Live Market Data
              </h3>
              <p className="text-xs leading-relaxed text-[#8b8988]">
                Real-time public feeds sourced from NSE NIFTY 50 (Yahoo Finance) and Binance Spot
                REST &amp; WebSockets. All executions use simulated virtual ZAP currency for paper
                trading and strategy testing.
              </p>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8b8988]">
            <span>© {new Date().getFullYear()} Zapline Trading Systems. Virtual ZAP Paper Trading.</span>
            <span>Next.js · Rust Order Matcher · Go Market Feed</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
