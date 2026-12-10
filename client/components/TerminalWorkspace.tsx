'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  Star,
  Play,
  Pause,
  SlidersHorizontal,
  BarChart2,
  ChevronDown,
  Clock,
  X,
  Bell,
  Wallet,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { SiteHeader } from './SiteHeader';
import { useTrading } from './TradingProvider';
import {
  TradingChartCanvas,
  type ActiveIndicators,
  type ChartStyleType,
} from './TradingChartCanvas';
import {
  MARKET_INSTRUMENTS,
  INSTRUMENT_MAP,
  TIMEFRAMES,
  type Candle,
  type TimeframeKey,
  type OrderBookSnapshot,
  type RecentTrade,
  applyLiveTickToCandles,
  getTimeframeSeconds,
  formatPrice,
  formatCompact,
} from '@/lib/markets';
import { calcPositionUnrealizedPnl, type OrderSide, type OrderType } from '@/lib/trading';
import type { ChartDrawing } from '@/lib/drawings';

const CHART_STYLES: { id: ChartStyleType; label: string }[] = [
  { id: 'candles', label: 'Candles' },
  { id: 'hollow', label: 'Hollow' },
  { id: 'heikin', label: 'Heikin Ashi' },
  { id: 'bars', label: 'Bars' },
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
];

const LEVERAGE_OPTIONS = [1, 2, 5, 10, 20];

export function TerminalWorkspace() {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get('symbol')?.toUpperCase();
  const initialSymbol =
    initialParam && INSTRUMENT_MAP[initialParam] ? initialParam : 'NIFTY50';

  const {
    ticks,
    tickVersion,
    isFeedLive,
    setIsFeedLive,
    tickIntervalMs,
    setTickIntervalMs,
    trading,
    metrics,
    favorites,
    toggleFavorite,
    drawingsBySymbol,
    setDrawingsForSymbol,
    placeOrder,
    closePosition,
    cancelOrder,
    addAlert,
    removeAlert,
    pushToast,
  } = useTrading();

  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialSymbol);
  const [timeframe, setTimeframe] = useState<TimeframeKey>('1m');
  const [chartStyle, setChartStyle] = useState<ChartStyleType>('candles');
  const [indicators, setIndicators] = useState<ActiveIndicators>({
    sma20: true,
    ema50: false,
    bb: false,
    vwap: false,
    volume: true,
    rsi: false,
    macd: false,
  });
  const [showIndicatorsMenu, setShowIndicatorsMenu] = useState(false);
  const [showChartStyleMenu, setShowChartStyleMenu] = useState(false);
  const [showWatchlist, setShowWatchlist] = useState(true);

  // Watchlist filtering
  const [watchlistFilter, setWatchlistFilter] = useState<'all' | 'index' | 'crypto' | 'saved'>('all');
  const [watchlistQuery, setWatchlistQuery] = useState('');

  // Drawings persisted & synced across open tabs via BroadcastChannel
  const drawings = useMemo(
    () => drawingsBySymbol[selectedSymbol] ?? [],
    [drawingsBySymbol, selectedSymbol]
  );
  const setDrawings = useCallback(
    (next: ChartDrawing[] | ((prev: ChartDrawing[]) => ChartDrawing[])) => {
      setDrawingsForSymbol(selectedSymbol, next);
    },
    [selectedSymbol, setDrawingsForSymbol]
  );

  // Right panel tabs: Trade ticket vs Order Book / Tape
  const [rightTab, setRightTab] = useState<'trade' | 'book'>('trade');
  const [orderSide, setOrderSide] = useState<OrderSide>('buy');
  const [orderType, setOrderType] = useState<OrderType>('market');
  const [qtyInput, setQtyInput] = useState('0.25');
  const [priceInput, setPriceInput] = useState('');
  const [leverage, setLeverage] = useState(5);
  const [tpInput, setTpInput] = useState('');
  const [slInput, setSlInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Bottom dock tabs
  const [dockTab, setDockTab] = useState<'positions' | 'orders' | 'history' | 'alerts'>('positions');

  const instrument = INSTRUMENT_MAP[selectedSymbol] ?? MARKET_INSTRUMENTS[0];
  const activeTick = ticks[instrument.symbol];

  // Real historical + live forming candle series fetched from /api/market/klines
  const [candles, setCandles] = useState<Candle[]>([]);
  const [candlesLoading, setCandlesLoading] = useState(true);
  const [candlesError, setCandlesError] = useState<string | null>(null);
  const [candleSource, setCandleSource] = useState<string>('');
  const [candleReloadKey, setCandleReloadKey] = useState(0);

  // Real Level-2 order book + recent exchange trades fetched from /api/market/book
  const [orderBook, setOrderBook] = useState<OrderBookSnapshot | null>(null);
  const [recentTrades, setRecentTrades] = useState<RecentTrade[]>([]);
  const [bookLoading, setBookLoading] = useState(false);

  const livePrice = activeTick?.price ?? candles[candles.length - 1]?.close ?? 0;
  const lastAppliedTickTimeRef = useRef<number>(0);

  // Fetch real OHLCV klines when symbol, timeframe, or retry changes
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const inst = INSTRUMENT_MAP[selectedSymbol] ?? MARKET_INSTRUMENTS[0];

    const fetchKlines = async () => {
      try {
        setCandlesLoading(true);
        setCandlesError(null);
        const res = await fetch(
          `/api/market/klines?symbol=${encodeURIComponent(inst.symbol)}&interval=${encodeURIComponent(
            timeframe
          )}&limit=200`,
          { cache: 'no-store', signal: controller.signal }
        );
        const data = (await res.json()) as {
          candles?: Candle[];
          source?: string;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !Array.isArray(data.candles)) {
          throw new Error(data.error || `Failed to load real candles (HTTP ${res.status})`);
        }
        setCandles(data.candles);
        setCandleSource(data.source || '');
        setCandlesLoading(false);
        const latestClose = data.candles[data.candles.length - 1]?.close;
        if (latestClose && latestClose > 0) {
          setPriceInput(latestClose.toFixed(inst.decimals));
        }
        setFormError(null);
      } catch (err) {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setCandles([]);
        setCandlesError(err instanceof Error ? err.message : 'Failed to load live candles');
        setCandlesLoading(false);
      }
    };

    void fetchKlines();
    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedSymbol, timeframe, candleReloadKey]);

  // Apply every real exchange live tick to the forming candle
  useEffect(() => {
    if (tickVersion === 0) return;
    const inst = INSTRUMENT_MAP[selectedSymbol];
    const tk = ticks[selectedSymbol];
    if (!inst || !tk || tk.price <= 0) return;
    if (tk.updatedAt <= lastAppliedTickTimeRef.current) return;

    const rafId = window.requestAnimationFrame(() => {
      lastAppliedTickTimeRef.current = tk.updatedAt;
      setCandles((prev) => {
        if (prev.length === 0) return prev;
        return applyLiveTickToCandles(
          prev,
          tk.price,
          getTimeframeSeconds(timeframe),
          Math.floor(tk.updatedAt / 1000),
          inst.decimals,
          0
        );
      });
    });
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickVersion, selectedSymbol, timeframe]);

  // Fetch real Level-2 order book & recent trades from /api/market/book
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const loadBook = async () => {
      try {
        setBookLoading(true);
        const res = await fetch(
          `/api/market/book?symbol=${encodeURIComponent(selectedSymbol)}`,
          { cache: 'no-store', signal: controller.signal }
        );
        const data = (await res.json()) as {
          orderBook?: OrderBookSnapshot;
          trades?: RecentTrade[];
        };
        if (!active) return;
        if (res.ok && data.orderBook) {
          setOrderBook(data.orderBook);
          setRecentTrades(Array.isArray(data.trades) ? data.trades : []);
        }
        setBookLoading(false);
      } catch {
        if (!active) return;
        setBookLoading(false);
      }
    };

    void loadBook();

    if (!isFeedLive || rightTab !== 'book') {
      return () => {
        active = false;
        controller.abort();
      };
    }

    const timer = setInterval(() => {
      if (active) void loadBook();
    }, 3000);

    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [selectedSymbol, rightTab, isFeedLive]);

  // Filtered Watchlist (NIFTY 50 + 50 Live Crypto)
  const filteredInstruments = useMemo(() => {
    return MARKET_INSTRUMENTS.filter((item) => {
      if (watchlistFilter === 'index' && item.category !== 'index') return false;
      if (watchlistFilter === 'crypto' && item.category !== 'crypto') return false;
      if (watchlistFilter === 'saved' && !favorites.includes(item.symbol)) return false;
      if (watchlistQuery.trim()) {
        const q = watchlistQuery.toLowerCase();
        return (
          item.symbol.toLowerCase().includes(q) ||
          item.displaySymbol.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.sector.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [watchlistFilter, watchlistQuery, favorites]);

  // Order calculation preview
  const parsedQty = parseFloat(qtyInput);
  const parsedExecPrice =
    orderType === 'market' ? livePrice : parseFloat(priceInput) || livePrice;
  const estNotional =
    Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty * parsedExecPrice : 0;
  const estMargin = estNotional / leverage;
  const estFee = estNotional * 0.0005;

  const handleQuickPercent = (pct: number) => {
    const usable = trading.balance * pct * 0.98;
    if (parsedExecPrice <= 0) return;
    const rawQty = (usable * leverage) / parsedExecPrice;
    const precision = parsedExecPrice > 1000 ? 4 : parsedExecPrice > 1 ? 2 : 0;
    setQtyInput(Math.max(0.0001, rawQty).toFixed(precision));
    setFormError(null);
  };

  const handleOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const qty = parseFloat(qtyInput);
    const triggerPrice = orderType === 'market' ? livePrice : parseFloat(priceInput);
    const tp = tpInput.trim() ? parseFloat(tpInput) : undefined;
    const sl = slInput.trim() ? parseFloat(slInput) : undefined;

    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Enter a positive order quantity.');
      return;
    }
    if (orderType !== 'market' && (!Number.isFinite(triggerPrice) || triggerPrice <= 0)) {
      setFormError('Enter a valid positive limit/stop trigger price.');
      return;
    }

    const res = placeOrder({
      symbol: instrument.symbol,
      side: orderSide,
      type: orderType,
      quantity: qty,
      price: triggerPrice,
      leverage,
      takeProfit: tp && Number.isFinite(tp) && tp > 0 ? tp : undefined,
      stopLoss: sl && Number.isFinite(sl) && sl > 0 ? sl : undefined,
    });

    if (!res.ok && res.error) {
      setFormError(res.error);
    } else {
      setDockTab(orderType === 'market' ? 'positions' : 'orders');
    }
  };

  const handleQuickLimitFromChart = (side: 'buy' | 'sell', price: number) => {
    setRightTab('trade');
    setOrderSide(side);
    setOrderType('limit');
    setPriceInput(price.toFixed(instrument.decimals));
    setFormError(null);
    pushToast(
      `Prepared ${side.toUpperCase()} Limit @ ${formatPrice(price, instrument.decimals)}`,
      side === 'buy' ? 'green' : 'red'
    );
  };

  const toggleIndicator = (key: keyof ActiveIndicators) => {
    setIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#05030a] text-[#f7f7f8]">
      <SiteHeader compact />

      {/* Top Terminal Instrument & Chart Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#090512] px-3 py-1.5 text-xs">
        {/* Left: Watchlist toggle + Active Symbol + Live Price Stats */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowWatchlist((v) => !v)}
            aria-label={showWatchlist ? 'Hide markets watchlist' : 'Show markets watchlist'}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-[#8b8988] hover:text-white"
          >
            {showWatchlist ? (
              <PanelLeftClose className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold text-white" data-testid="active-symbol">
              {instrument.displaySymbol}
            </span>
            <span className="text-[11px] text-[#8b8988] hidden sm:inline">{instrument.name}</span>
          </div>

          <div className="h-4 w-px bg-white/10" />

          <div className="flex items-center gap-3 font-mono-tabular">
            <span
              data-testid="live-price"
              className={`text-sm font-bold transition-colors ${
                activeTick?.lastTickDir === 'down' ? 'text-[#f03b2a]' : 'text-[#45b558]'
              }`}
            >
              {formatPrice(livePrice, instrument.decimals)}
            </span>
            <span
              className={`text-xs font-semibold ${
                (activeTick?.change24h ?? 0) >= 0 ? 'text-[#45b558]' : 'text-[#f03b2a]'
              }`}
            >
              {(activeTick?.change24h ?? 0) >= 0 ? '+' : ''}
              {(activeTick?.change24h ?? 0).toFixed(2)}%
            </span>
            <span className="hidden md:inline text-[11px] text-[#8b8988]">
              24h H:{' '}
              <span className="text-[#f7f7f8]">
                {formatPrice(activeTick?.high24h ?? livePrice, instrument.decimals)}
              </span>
            </span>
            <span className="hidden md:inline text-[11px] text-[#8b8988]">
              L:{' '}
              <span className="text-[#f7f7f8]">
                {formatPrice(activeTick?.low24h ?? livePrice, instrument.decimals)}
              </span>
            </span>
            <span className="hidden xl:inline text-[11px] text-[#8b8988]">
              Vol:{' '}
              <span className="text-[#f7f7f8]">{formatCompact(activeTick?.volume24h ?? 0)}</span>
            </span>
          </div>
        </div>

        {/* Center/Right: Timeframe Tabs + Chart Style + Indicators + Feed Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Timeframe Selector */}
          <div
            role="tablist"
            aria-label="Chart Timeframe"
            className="flex items-center rounded-lg border border-white/10 bg-black/50 p-0.5"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.key}
                type="button"
                role="tab"
                aria-selected={timeframe === tf.key}
                onClick={() => setTimeframe(tf.key)}
                className={`rounded-md px-2 py-1 text-[11px] font-mono-tabular font-medium transition-colors whitespace-nowrap ${
                  timeframe === tf.key
                    ? 'bg-[#9312ff] text-white'
                    : 'text-[#8b8988] hover:text-white'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Chart Style Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowChartStyleMenu((v) => !v);
                setShowIndicatorsMenu(false);
              }}
              aria-expanded={showChartStyleMenu}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-[#f7f7f8] hover:border-[#9312ff]/60 whitespace-nowrap"
            >
              <BarChart2 className="h-3.5 w-3.5 text-[#a020ff]" />
              <span>{CHART_STYLES.find((s) => s.id === chartStyle)?.label}</span>
              <ChevronDown className="h-3 w-3 text-[#8b8988]" />
            </button>
            {showChartStyleMenu && (
              <div className="absolute right-0 top-9 z-40 w-36 rounded-xl border border-[#9312ff]/40 bg-[#0e0718] p-1 shadow-2xl">
                {CHART_STYLES.map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => {
                      setChartStyle(style.id);
                      setShowChartStyleMenu(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                      chartStyle === style.id
                        ? 'bg-[#9312ff]/25 text-white font-semibold'
                        : 'text-[#c9c7cc] hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{style.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Indicators Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowIndicatorsMenu((v) => !v);
                setShowChartStyleMenu(false);
              }}
              aria-expanded={showIndicatorsMenu}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-[#f7f7f8] hover:border-[#9312ff]/60 whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#a020ff]" />
              <span>Indicators</span>
              <span className="font-mono-tabular text-[10px] text-[#b774ff]">
                ({Object.values(indicators).filter(Boolean).length})
              </span>
            </button>

            {showIndicatorsMenu && (
              <div className="absolute right-0 top-9 z-40 w-52 rounded-xl border border-[#9312ff]/40 bg-[#0e0718] p-2 shadow-2xl space-y-1">
                <div className="px-2 py-1 text-[10px] font-semibold text-[#8b8988]">
                  Overlays & Sub-Panes
                </div>
                {(
                  [
                    { key: 'sma20', label: 'SMA (20)', color: '#38bdf8' },
                    { key: 'ema50', label: 'EMA (50)', color: '#f59e0b' },
                    { key: 'bb', label: 'Bollinger Bands (20,2)', color: '#a020ff' },
                    { key: 'vwap', label: 'VWAP', color: '#e879f9' },
                    { key: 'volume', label: 'Volume Histogram', color: '#45b558' },
                    { key: 'rsi', label: 'RSI (14) Pane', color: '#c084fc' },
                    { key: 'macd', label: 'MACD (12,26,9) Pane', color: '#38bdf8' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-white/[0.05]"
                  >
                    <span className="flex items-center gap-2 text-[#f7f7f8]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={indicators[item.key]}
                      onChange={() => toggleIndicator(item.key)}
                      className="accent-[#9312ff]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Live Tick Feed Play/Pause + Speed */}
          <button
            type="button"
            onClick={() => setIsFeedLive(!isFeedLive)}
            aria-label={isFeedLive ? 'Pause live market ticks' : 'Resume live market ticks'}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              isFeedLive
                ? 'border-[#45b558]/40 bg-[#45b558]/10 text-[#45b558]'
                : 'border-white/10 bg-white/[0.03] text-[#8b8988]'
            }`}
          >
            {isFeedLive ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{isFeedLive ? 'Live Ticks' : 'Paused'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setTickIntervalMs(tickIntervalMs === 1000 ? 500 : tickIntervalMs === 500 ? 2000 : 1000)
            }
            aria-label="Cycle live tick speed"
            title="Tick interval speed"
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] font-mono-tabular text-[#c9c7cc] hover:text-white whitespace-nowrap"
          >
            <Clock className="h-3 w-3 text-[#8b8988]" />
            <span>{tickIntervalMs / 1000}s</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column TradingView Workspace */}
      <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
        {/* Left Watchlist Sidebar: NIFTY 50 + 50 Live Crypto */}
        {showWatchlist && (
          <aside
            aria-label="Markets Watchlist"
            className="flex w-full lg:w-[252px] shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-white/10 bg-[#08040f] max-h-[260px] lg:max-h-[calc(100vh-92px)]"
          >
            <div className="p-2.5 border-b border-white/10 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8b8988]" />
                <input
                  type="text"
                  value={watchlistQuery}
                  onChange={(e) => setWatchlistQuery(e.target.value)}
                  placeholder="Search NIFTY 50, BTC, ETH..."
                  aria-label="Filter watchlist markets"
                  className="w-full rounded-lg border border-white/10 bg-black/60 py-1.5 pl-8 pr-2.5 text-xs text-[#f7f7f8] placeholder-[#8b8988] focus:border-[#9312ff] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-4 gap-1 rounded-lg bg-black/50 p-0.5 text-[10px]">
                {(
                  [
                    { id: 'all', label: 'All (51)' },
                    { id: 'index', label: 'NIFTY' },
                    { id: 'crypto', label: 'Crypto' },
                    { id: 'saved', label: 'Saved' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setWatchlistFilter(tab.id)}
                    className={`rounded-md py-1 font-medium transition-colors whitespace-nowrap ${
                      watchlistFilter === tab.id
                        ? 'bg-[#9312ff] text-white'
                        : 'text-[#8b8988] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
              {filteredInstruments.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#8b8988]">
                  No markets match your filter.
                </div>
              ) : (
                filteredInstruments.map((item) => {
                  const tk = ticks[item.symbol];
                  const active = item.symbol === selectedSymbol;
                  const isFav = favorites.includes(item.symbol);
                  const hasTick = Boolean(tk && tk.price > 0);
                  const chg = tk?.change24h ?? 0;

                  return (
                    <div
                      key={item.symbol}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                        active
                          ? 'bg-[#9312ff]/20 border-l-0'
                          : 'hover:bg-white/[0.035]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFavorite(item.symbol)}
                        aria-label={`${isFav ? 'Remove' : 'Add'} ${item.displaySymbol} favorite`}
                        className={`shrink-0 p-0.5 ${
                          isFav ? 'text-[#f59e0b]' : 'text-[#524e59] hover:text-[#8b8988]'
                        }`}
                      >
                        <Star className={`h-3 w-3 ${isFav ? 'fill-[#f59e0b]' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedSymbol(item.symbol)}
                        className="flex flex-1 items-center justify-between gap-2 text-left min-w-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs font-semibold truncate ${
                                active ? 'text-white' : 'text-[#e8e6ec]'
                              }`}
                            >
                              {item.displaySymbol}
                            </span>
                            {item.category === 'index' && (
                              <span className="text-[9px] font-semibold text-[#c86dff]">IDX</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#8b8988] truncate">{item.name}</div>
                        </div>

                        <div className="text-right font-mono-tabular shrink-0">
                          <div className="text-xs font-medium text-[#f7f7f8]">
                            {hasTick ? formatPrice(tk.price, item.decimals) : '—'}
                          </div>
                          <div
                            className={`text-[10px] font-medium ${
                              !hasTick
                                ? 'text-[#8b8988]'
                                : chg >= 0
                                ? 'text-[#45b558]'
                                : 'text-[#f03b2a]'
                            }`}
                          >
                            {hasTick ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : '...'}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Center Column: Chart Canvas + Bottom Positions/Orders/Alerts Dock */}
        <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
          {/* Interactive Chart Area */}
          <div className="h-[460px] lg:h-[58vh] min-h-[380px] w-full border-b border-white/10">
            <TradingChartCanvas
              instrument={instrument}
              timeframe={timeframe}
              candles={candles}
              chartStyle={chartStyle}
              indicators={indicators}
              positions={trading.positions}
              alerts={trading.alerts}
              drawings={drawings}
              isLoading={candlesLoading}
              error={candlesError}
              feedSource={candleSource}
              onRetry={() => setCandleReloadKey((k) => k + 1)}
              onChangeDrawings={setDrawings}
              onQuickLimitOrder={handleQuickLimitFromChart}
              onAddAlert={addAlert}
              onNotify={pushToast}
            />
          </div>

          {/* Bottom Execution Dock */}
          <section
            aria-label="Positions and Orders"
            className="flex flex-1 flex-col bg-[#08040f] min-h-[210px]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
              <div role="tablist" className="flex items-center gap-1">
                {(
                  [
                    { id: 'positions', label: `Positions (${trading.positions.length})` },
                    { id: 'orders', label: `Open Orders (${trading.pendingOrders.length})` },
                    { id: 'history', label: `Trade History (${trading.tradeHistory.length})` },
                    { id: 'alerts', label: `Price Alerts (${trading.alerts.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={dockTab === tab.id}
                    onClick={() => setDockTab(tab.id)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      dockTab === tab.id
                        ? 'bg-[#9312ff]/25 text-white border border-[#9312ff]/45'
                        : 'text-[#8b8988] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 text-[11px] font-mono-tabular">
                <span className="text-[#8b8988]">
                  Unrealized P&L:{' '}
                  <span
                    className={
                      metrics.unrealizedPnl >= 0 ? 'text-[#45b558] font-semibold' : 'text-[#f03b2a] font-semibold'
                    }
                  >
                    {metrics.unrealizedPnl >= 0 ? '+' : ''}
                    {metrics.unrealizedPnl.toFixed(2)} ZAP
                  </span>
                </span>
                <span className="hidden sm:inline text-[#8b8988]">
                  Margin Used:{' '}
                  <span className="text-[#f7f7f8]">{metrics.marginUsed.toFixed(2)} ZAP</span>
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-x-auto overflow-y-auto">
              {dockTab === 'positions' && (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[11px] text-[#8b8988]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Market</th>
                      <th className="px-3 py-2 font-medium">Side</th>
                      <th className="px-3 py-2 font-medium text-right">Qty</th>
                      <th className="px-3 py-2 font-medium text-right">Entry</th>
                      <th className="px-3 py-2 font-medium text-right">Mark</th>
                      <th className="px-3 py-2 font-medium text-right">Margin (ZAP)</th>
                      <th className="px-3 py-2 font-medium text-right">Unrealized P&L</th>
                      <th className="px-3 py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono-tabular">
                    {trading.positions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-3 py-6 text-center font-sans text-[#8b8988]">
                          No open positions. Place a Market or Limit order using virtual ZAP currency.
                        </td>
                      </tr>
                    ) : (
                      trading.positions.map((pos) => {
                        const inst = INSTRUMENT_MAP[pos.symbol];
                        const mark = ticks[pos.symbol]?.price ?? pos.entryPrice;
                        const pnl = calcPositionUnrealizedPnl(pos, mark);
                        const roe = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
                        return (
                          <tr key={pos.id} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-2 font-sans font-semibold text-white">
                              <button
                                type="button"
                                onClick={() => setSelectedSymbol(pos.symbol)}
                                className="hover:text-[#c86dff]"
                              >
                                {inst?.displaySymbol ?? pos.symbol}
                              </button>
                              <span className="ml-1.5 text-[10px] font-mono text-[#8b8988]">
                                {pos.leverage}x
                              </span>
                            </td>
                            <td
                              className={`px-3 py-2 font-semibold ${
                                pos.side === 'buy' ? 'text-[#45b558]' : 'text-[#f03b2a]'
                              }`}
                            >
                              {pos.side === 'buy' ? 'LONG' : 'SHORT'}
                            </td>
                            <td className="px-3 py-2 text-right text-[#f7f7f8]">{pos.quantity}</td>
                            <td className="px-3 py-2 text-right text-[#c9c7cc]">
                              {formatPrice(pos.entryPrice, inst?.decimals ?? 2)}
                            </td>
                            <td className="px-3 py-2 text-right text-[#f7f7f8]">
                              {formatPrice(mark, inst?.decimals ?? 2)}
                            </td>
                            <td className="px-3 py-2 text-right text-[#c9c7cc]">
                              {pos.margin.toFixed(2)}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-semibold ${
                                pnl >= 0 ? 'text-[#45b558]' : 'text-[#f03b2a]'
                              }`}
                            >
                              {pnl >= 0 ? '+' : ''}
                              {pnl.toFixed(2)} ({roe >= 0 ? '+' : ''}
                              {roe.toFixed(1)}%)
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => closePosition(pos.id)}
                                className="rounded-md border border-[#f03b2a]/40 bg-[#f03b2a]/10 px-2.5 py-1 font-sans text-[11px] font-medium text-[#f03b2a] hover:bg-[#f03b2a] hover:text-white transition-colors"
                              >
                                Close
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}

              {dockTab === 'orders' && (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[11px] text-[#8b8988]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Market</th>
                      <th className="px-3 py-2 font-medium">Type</th>
                      <th className="px-3 py-2 font-medium">Side</th>
                      <th className="px-3 py-2 font-medium text-right">Qty</th>
                      <th className="px-3 py-2 font-medium text-right">Trigger Price</th>
                      <th className="px-3 py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono-tabular">
                    {trading.pendingOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center font-sans text-[#8b8988]">
                          No open Limit or Stop orders. Right-click anywhere on the chart to stage a Limit order.
                        </td>
                      </tr>
                    ) : (
                      trading.pendingOrders.map((ord) => {
                        const inst = INSTRUMENT_MAP[ord.symbol];
                        return (
                          <tr key={ord.id} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-2 font-sans font-semibold text-white">
                              {inst?.displaySymbol ?? ord.symbol}
                            </td>
                            <td className="px-3 py-2 uppercase text-[#b774ff]">{ord.type}</td>
                            <td
                              className={`px-3 py-2 font-semibold ${
                                ord.side === 'buy' ? 'text-[#45b558]' : 'text-[#f03b2a]'
                              }`}
                            >
                              {ord.side.toUpperCase()}
                            </td>
                            <td className="px-3 py-2 text-right">{ord.quantity}</td>
                            <td className="px-3 py-2 text-right">
                              {formatPrice(ord.triggerPrice, inst?.decimals ?? 2)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => cancelOrder(ord.id)}
                                className="rounded-md border border-white/15 px-2.5 py-1 font-sans text-[11px] text-[#c9c7cc] hover:border-[#f03b2a] hover:text-[#f03b2a]"
                              >
                                Cancel
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}

              {dockTab === 'history' && (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[11px] text-[#8b8988]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Time</th>
                      <th className="px-3 py-2 font-medium">Market</th>
                      <th className="px-3 py-2 font-medium">Action</th>
                      <th className="px-3 py-2 font-medium text-right">Qty</th>
                      <th className="px-3 py-2 font-medium text-right">Fill Price</th>
                      <th className="px-3 py-2 font-medium text-right">Fee (ZAP)</th>
                      <th className="px-3 py-2 font-medium text-right">Realized P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono-tabular">
                    {trading.tradeHistory.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center font-sans text-[#8b8988]">
                          No executed trades yet.
                        </td>
                      </tr>
                    ) : (
                      trading.tradeHistory.map((trd) => {
                        const inst = INSTRUMENT_MAP[trd.symbol];
                        return (
                          <tr key={trd.id} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-2 text-[#8b8988]">
                              {new Date(trd.timestamp).toLocaleTimeString('en-US', { hour12: false })}
                            </td>
                            <td className="px-3 py-2 font-sans font-semibold text-white">
                              {inst?.displaySymbol ?? trd.symbol}
                            </td>
                            <td className="px-3 py-2 uppercase">
                              <span
                                className={
                                  trd.side === 'buy' ? 'text-[#45b558]' : 'text-[#f03b2a]'
                                }
                              >
                                {trd.action} {trd.side}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">{trd.quantity}</td>
                            <td className="px-3 py-2 text-right">
                              {formatPrice(trd.price, inst?.decimals ?? 2)}
                            </td>
                            <td className="px-3 py-2 text-right text-[#8b8988]">
                              {trd.fee.toFixed(2)}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-semibold ${
                                trd.action === 'open'
                                  ? 'text-[#8b8988]'
                                  : trd.realizedPnl >= 0
                                  ? 'text-[#45b558]'
                                  : 'text-[#f03b2a]'
                              }`}
                            >
                              {trd.action === 'open'
                                ? '—'
                                : `${trd.realizedPnl >= 0 ? '+' : ''}${trd.realizedPnl.toFixed(2)} ZAP`}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}

              {dockTab === 'alerts' && (
                <div className="p-3 space-y-2">
                  {trading.alerts.length === 0 ? (
                    <div className="py-4 text-center text-xs text-[#8b8988]">
                      No price alerts set. Right-click anywhere on the chart to add a live price alert.
                    </div>
                  ) : (
                    trading.alerts.map((al) => {
                      const inst = INSTRUMENT_MAP[al.symbol];
                      return (
                        <div
                          key={al.id}
                          className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <Bell
                              className={`h-3.5 w-3.5 ${
                                al.triggered ? 'text-[#45b558]' : 'text-[#f59e0b]'
                              }`}
                            />
                            <span className="font-semibold text-white">
                              {inst?.displaySymbol ?? al.symbol}
                            </span>
                            <span className="text-[#8b8988]">
                              crosses {al.condition}{' '}
                              <span className="font-mono-tabular text-[#f7f7f8]">
                                {formatPrice(al.targetPrice, inst?.decimals ?? 2)}
                              </span>
                            </span>
                            <span
                              className={`text-[11px] font-medium ${
                                al.triggered ? 'text-[#45b558]' : 'text-[#b774ff]'
                              }`}
                            >
                              {al.triggered ? 'Triggered' : 'Watching'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeAlert(al.id)}
                            aria-label={`Remove alert for ${al.symbol}`}
                            className="rounded p-1 text-[#8b8988] hover:text-[#f03b2a]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Panel: Virtual ZAP Order Ticket + Live Order Book / Tape */}
        <aside
          aria-label="Order Entry and Order Book"
          className="flex w-full lg:w-[296px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-white/10 bg-[#090512]"
        >
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-white/10 p-1.5 gap-1">
            <button
              type="button"
              onClick={() => setRightTab('trade')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                rightTab === 'trade'
                  ? 'bg-[#9312ff] text-white'
                  : 'text-[#8b8988] hover:text-white'
              }`}
            >
              Order Ticket
            </button>
            <button
              type="button"
              onClick={() => setRightTab('book')}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                rightTab === 'book'
                  ? 'bg-[#9312ff] text-white'
                  : 'text-[#8b8988] hover:text-white'
              }`}
            >
              Book & Ticks
            </button>
          </div>

          {rightTab === 'trade' ? (
            <form onSubmit={handleOrderSubmit} className="flex flex-1 flex-col gap-3 p-3.5 text-xs">
              {/* Virtual ZAP Balance Header */}
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/50 px-3 py-2">
                <span className="flex items-center gap-1.5 text-[#8b8988]">
                  <Wallet className="h-3.5 w-3.5 text-[#a020ff]" />
                  Available ZAP
                </span>
                <span
                  data-testid="available-zap"
                  className="font-mono-tabular font-semibold text-white"
                >
                  {trading.balance.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>

              {/* Buy / Sell Segmented Switch */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/60 p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setOrderSide('buy')}
                  className={`rounded-lg py-2 text-xs font-bold transition-all ${
                    orderSide === 'buy'
                      ? 'bg-[#45b558] text-[#05030a]'
                      : 'text-[#8b8988] hover:text-white'
                  }`}
                >
                  Buy / Long
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSide('sell')}
                  className={`rounded-lg py-2 text-xs font-bold transition-all ${
                    orderSide === 'sell'
                      ? 'bg-[#f03b2a] text-white'
                      : 'text-[#8b8988] hover:text-white'
                  }`}
                >
                  Sell / Short
                </button>
              </div>

              {/* Order Type Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/50 p-0.5 border border-white/10">
                {(['market', 'limit', 'stop'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setOrderType(type);
                      if (type !== 'market' && !priceInput) {
                        setPriceInput(livePrice.toFixed(instrument.decimals));
                      }
                    }}
                    className={`rounded-md py-1.5 text-[11px] font-medium capitalize transition-colors ${
                      orderType === type
                        ? 'bg-white/10 text-white'
                        : 'text-[#8b8988] hover:text-white'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>

              {/* Trigger Price (for Limit / Stop) */}
              {orderType !== 'market' && (
                <div>
                  <label
                    htmlFor="order-price-input"
                    className="mb-1 block text-[11px] text-[#8b8988]"
                  >
                    {orderType === 'limit' ? 'Limit Price' : 'Stop Trigger Price'}
                  </label>
                  <input
                    id="order-price-input"
                    type="number"
                    step="any"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 font-mono-tabular text-xs text-white focus:border-[#9312ff] focus:outline-none"
                  />
                </div>
              )}

              {/* Quantity */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <label htmlFor="order-qty-input" className="text-[#8b8988]">
                    Quantity ({instrument.displaySymbol.split('/')[0]})
                  </label>
                  <span className="font-mono-tabular text-[#8b8988]">
                    @ {formatPrice(parsedExecPrice, instrument.decimals)}
                  </span>
                </div>
                <input
                  id="order-qty-input"
                  type="number"
                  step="any"
                  value={qtyInput}
                  onChange={(e) => {
                    setQtyInput(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 font-mono-tabular text-xs text-white focus:border-[#9312ff] focus:outline-none"
                />
                <div className="mt-1.5 grid grid-cols-4 gap-1">
                  {[0.1, 0.25, 0.5, 1].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleQuickPercent(pct)}
                      className="rounded border border-white/10 bg-white/[0.03] py-1 font-mono-tabular text-[10px] text-[#c9c7cc] hover:border-[#9312ff] hover:text-white"
                    >
                      {pct * 100}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Leverage */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-[#8b8988]">Leverage</span>
                  <span className="font-mono-tabular font-semibold text-[#c86dff]">
                    {leverage}x
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {LEVERAGE_OPTIONS.map((lev) => (
                    <button
                      key={lev}
                      type="button"
                      onClick={() => setLeverage(lev)}
                      className={`rounded-md py-1 font-mono-tabular text-[11px] font-medium border transition-colors ${
                        leverage === lev
                          ? 'border-[#9312ff] bg-[#9312ff]/25 text-white'
                          : 'border-white/10 bg-white/[0.03] text-[#8b8988] hover:text-white'
                      }`}
                    >
                      {lev}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional TP / SL */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="order-tp-input" className="mb-1 block text-[10px] text-[#8b8988]">
                    Take Profit (opt.)
                  </label>
                  <input
                    id="order-tp-input"
                    type="number"
                    step="any"
                    placeholder="Price"
                    value={tpInput}
                    onChange={(e) => setTpInput(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-black/60 px-2.5 py-1.5 font-mono-tabular text-xs text-white placeholder-[#524e59] focus:border-[#45b558] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="order-sl-input" className="mb-1 block text-[10px] text-[#8b8988]">
                    Stop Loss (opt.)
                  </label>
                  <input
                    id="order-sl-input"
                    type="number"
                    step="any"
                    placeholder="Price"
                    value={slInput}
                    onChange={(e) => setSlInput(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-black/60 px-2.5 py-1.5 font-mono-tabular text-xs text-white placeholder-[#524e59] focus:border-[#f03b2a] focus:outline-none"
                  />
                </div>
              </div>

              {/* Cost Breakdown */}
              <div className="space-y-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 text-[11px] font-mono-tabular">
                <div className="flex justify-between">
                  <span className="font-sans text-[#8b8988]">Order Value</span>
                  <span className="text-[#f7f7f8]">{estNotional.toFixed(2)} ZAP</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#8b8988]">Required Margin</span>
                  <span className="text-[#f7f7f8]">{estMargin.toFixed(2)} ZAP</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#8b8988]">Est. Fee (0.05%)</span>
                  <span className="text-[#8b8988]">{estFee.toFixed(2)} ZAP</span>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#f03b2a]/50 bg-[#f03b2a]/10 px-2.5 py-2 text-[11px] text-[#ff9b92]"
                >
                  {formError}
                </div>
              )}

              <button
                type="submit"
                className={`mt-auto w-full rounded-full py-2.5 text-xs font-bold tracking-wide transition-all ${
                  orderSide === 'buy'
                    ? 'bg-[#45b558] text-[#05030a] hover:brightness-110 shadow-[0_0_20px_rgba(69,181,88,0.35)]'
                    : 'bg-[#f03b2a] text-white hover:brightness-110 shadow-[0_0_20px_rgba(240,59,42,0.35)]'
                }`}
              >
                {orderSide === 'buy' ? 'Place Buy / Long' : 'Place Sell / Short'} ({orderType})
              </button>
            </form>
          ) : (
            /* Real Exchange Order Book + Recent Trades Tape */
            <div className="flex flex-1 flex-col overflow-hidden text-[11px] font-mono-tabular">
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10px] font-sans text-[#8b8988]">
                <span>{orderBook?.source ?? 'Live Exchange Feed'}</span>
                {bookLoading && <span className="text-[#b774ff]">Syncing...</span>}
              </div>

              {orderBook && orderBook.asks.length > 0 && orderBook.bids.length > 0 ? (
                <>
                  <div className="grid grid-cols-3 border-b border-white/10 px-3 py-1.5 text-[10px] font-sans text-[#8b8988]">
                    <span>Price</span>
                    <span className="text-right">Size</span>
                    <span className="text-right">Total</span>
                  </div>

                  {/* Real Asks */}
                  <div className="px-2 py-1 space-y-0.5">
                    {orderBook.asks.map((lvl, idx) => (
                      <button
                        key={`ask-${idx}`}
                        type="button"
                        onClick={() => handleQuickLimitFromChart('sell', lvl.price)}
                        className="grid w-full grid-cols-3 rounded px-1.5 py-0.5 text-left hover:bg-[#f03b2a]/15"
                      >
                        <span className="text-[#f03b2a]">
                          {formatPrice(lvl.price, instrument.decimals)}
                        </span>
                        <span className="text-right text-[#c9c7cc]">{lvl.size}</span>
                        <span className="text-right text-[#8b8988]">{lvl.total}</span>
                      </button>
                    ))}
                  </div>

                  {/* Spread Row */}
                  <div className="flex items-center justify-between border-y border-white/10 bg-white/[0.03] px-3 py-1.5">
                    <span className="text-xs font-bold text-white">
                      {formatPrice(livePrice, instrument.decimals)}
                    </span>
                    <span className="text-[10px] text-[#8b8988]">
                      Spread {orderBook.spreadPct.toFixed(4)}%
                    </span>
                  </div>

                  {/* Real Bids */}
                  <div className="px-2 py-1 space-y-0.5">
                    {orderBook.bids.map((lvl, idx) => (
                      <button
                        key={`bid-${idx}`}
                        type="button"
                        onClick={() => handleQuickLimitFromChart('buy', lvl.price)}
                        className="grid w-full grid-cols-3 rounded px-1.5 py-0.5 text-left hover:bg-[#45b558]/15"
                      >
                        <span className="text-[#45b558]">
                          {formatPrice(lvl.price, instrument.decimals)}
                        </span>
                        <span className="text-right text-[#c9c7cc]">{lvl.size}</span>
                        <span className="text-right text-[#8b8988]">{lvl.total}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="border-b border-white/10 px-3 py-3 font-sans text-[11px] leading-relaxed text-[#8b8988]">
                  {orderBook?.note ?? 'Loading live exchange depth...'}
                </div>
              )}

              {/* Real Recent Trades / Ticks Tape */}
              <div className="mt-1 flex-1 overflow-y-auto border-t border-white/10 px-3 py-2">
                <div className="mb-1.5 font-sans text-[10px] font-semibold text-[#8b8988]">
                  {instrument.category === 'index'
                    ? 'Recent NSE 1m Index Ticks'
                    : 'Recent Exchange Trades'}
                </div>
                {recentTrades.length === 0 ? (
                  <div className="font-sans text-[11px] text-[#8b8988]">
                    Loading live exchange trades...
                  </div>
                ) : (
                  <div className="space-y-1">
                    {recentTrades.map((row) => (
                      <div key={row.id} className="grid grid-cols-3 text-[11px]">
                        <span
                          className={row.side === 'buy' ? 'text-[#45b558]' : 'text-[#f03b2a]'}
                        >
                          {formatPrice(row.price, instrument.decimals)}
                        </span>
                        <span className="text-right text-[#c9c7cc]">
                          {row.size > 0 ? formatCompact(row.size) : '—'}
                        </span>
                        <span className="text-right text-[#8b8988]">{row.time}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
