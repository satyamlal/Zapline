'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from 'react';
import { CRYPTO_SYMBOLS, INSTRUMENT_MAP, type MarketTick } from '@/lib/markets';
import {
  INITIAL_ZAP_BALANCE,
  type OrderRequest,
  type TradingState,
  createInitialTradingState,
  placeOrder as execPlaceOrder,
  closePosition as execClosePosition,
  cancelPendingOrder as execCancelPendingOrder,
  addPriceAlert as execAddPriceAlert,
  removePriceAlert as execRemovePriceAlert,
  processPriceTickForAccount,
  computeAccountMetrics,
  type AccountMetrics,
} from '@/lib/trading';
import type { ChartDrawing } from '@/lib/drawings';
import {
  createZaplineTabBus,
  type TabSyncBusHandle,
  type ZaplineBroadcastMessage,
} from '@/lib/broadcast';

const STORAGE_KEY = 'zapline_trading_state_v2';
const FAVORITES_KEY = 'zapline_favorites_v2';
const DRAWINGS_KEY = 'zapline_drawings_v2';

export interface ToastNotice {
  id: string;
  text: string;
  tone: 'violet' | 'green' | 'red';
}

export interface FeedSources {
  crypto: string;
  nifty: string;
}

interface TradingContextValue {
  ticks: Record<string, MarketTick>;
  tickVersion: number;
  isLoadingTicks: boolean;
  feedError: string | null;
  feedSources: FeedSources;
  refreshTicks: () => Promise<void>;
  isFeedLive: boolean;
  setIsFeedLive: (live: boolean) => void;
  tickIntervalMs: number;
  setTickIntervalMs: (ms: number) => void;
  trading: TradingState;
  metrics: AccountMetrics;
  favorites: string[];
  toggleFavorite: (symbol: string) => void;
  drawingsBySymbol: Record<string, ChartDrawing[]>;
  setDrawingsForSymbol: (
    symbol: string,
    next: ChartDrawing[] | ((prev: ChartDrawing[]) => ChartDrawing[])
  ) => void;
  placeOrder: (req: OrderRequest) => { ok: boolean; error?: string; message?: string };
  closePosition: (positionId: string) => void;
  cancelOrder: (orderId: string) => void;
  addAlert: (symbol: string, targetPrice: number) => void;
  removeAlert: (alertId: string) => void;
  topUpBalance: (amount: number) => void;
  resetAccount: () => void;
  toggleWalletConnection: () => void;
  toasts: ToastNotice[];
  pushToast: (text: string, tone?: 'violet' | 'green' | 'red') => void;
  dismissToast: (id: string) => void;
}

const TradingContext = createContext<TradingContextValue | null>(null);

export function TradingProvider({ children }: { children: React.ReactNode }) {
  const [ticks, setTicks] = useState<Record<string, MarketTick>>({});
  const [tickVersion, setTickVersion] = useState(0);
  const [isLoadingTicks, setIsLoadingTicks] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedSources, setFeedSources] = useState<FeedSources>({
    crypto: 'Binance Spot',
    nifty: 'NSE / Yahoo Finance',
  });
  const [isFeedLive, setIsFeedLiveState] = useState(true);
  const [tickIntervalMs, setTickIntervalMsState] = useState(1000);
  const [isLeaderTab, setIsLeaderTab] = useState(false);
  const [trading, setTrading] = useState<TradingState>(() => createInitialTradingState());
  const [favorites, setFavorites] = useState<string[]>([
    'NIFTY50',
    'BTCUSDT',
    'ETHUSDT',
    'SOLUSDT',
    'XRPUSDT',
  ]);
  const [drawingsBySymbol, setDrawingsBySymbol] = useState<Record<string, ChartDrawing[]>>({});
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const ticksRef = useRef(ticks);
  const tradingRef = useRef(trading);
  const favoritesRef = useRef(favorites);
  const feedSourcesRef = useRef(feedSources);
  const isFeedLiveRef = useRef(isFeedLive);
  const tickIntervalMsRef = useRef(tickIntervalMs);
  const isLeaderRef = useRef(isLeaderTab);
  const wsQueueRef = useRef<Record<string, MarketTick>>({});
  const busRef = useRef<TabSyncBusHandle | null>(null);
  const hasHydratedRef = useRef(false);
  const suppressTradingSyncRef = useRef(false);
  const suppressFavoritesSyncRef = useRef(false);
  const refreshFromNetworkRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    ticksRef.current = ticks;
  }, [ticks]);

  useEffect(() => {
    tradingRef.current = trading;
  }, [trading]);

  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);

  useEffect(() => {
    feedSourcesRef.current = feedSources;
  }, [feedSources]);

  useEffect(() => {
    isFeedLiveRef.current = isFeedLive;
  }, [isFeedLive]);

  useEffect(() => {
    tickIntervalMsRef.current = tickIntervalMs;
  }, [tickIntervalMs]);

  useEffect(() => {
    isLeaderRef.current = isLeaderTab;
  }, [isLeaderTab]);

  const pushToast = useCallback(
    (text: string, tone: 'violet' | 'green' | 'red' = 'violet') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, text, tone }, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate persisted virtual ZAP account, favorites, and chart drawings on client
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as TradingState;
          if (parsed && typeof parsed.balance === 'number' && Array.isArray(parsed.positions)) {
            suppressTradingSyncRef.current = true;
            setTrading(parsed);
          }
        }
        const favRaw = localStorage.getItem(FAVORITES_KEY);
        if (favRaw) {
          const favParsed = JSON.parse(favRaw) as string[];
          if (Array.isArray(favParsed)) {
            suppressFavoritesSyncRef.current = true;
            setFavorites(favParsed);
          }
        }
        const drawRaw = localStorage.getItem(DRAWINGS_KEY);
        if (drawRaw) {
          const drawParsed = JSON.parse(drawRaw) as Record<string, ChartDrawing[]>;
          if (drawParsed && typeof drawParsed === 'object') {
            setDrawingsBySymbol(drawParsed);
          }
        }
      } catch {
        // Ignore storage errors
      } finally {
        hasHydratedRef.current = true;
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist & broadcast virtual ZAP trading state locally across tabs via BroadcastChannel
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trading));
    } catch {
      // Ignore storage quota issues
    }
    if (suppressTradingSyncRef.current) {
      suppressTradingSyncRef.current = false;
      return;
    }
    busRef.current?.broadcast({ type: 'TRADING_STATE_SYNC', trading });
  }, [trading]);

  // Persist & broadcast favorites locally across tabs
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore
    }
    if (suppressFavoritesSyncRef.current) {
      suppressFavoritesSyncRef.current = false;
      return;
    }
    busRef.current?.broadcast({ type: 'FAVORITES_SYNC', favorites });
  }, [favorites]);

  const setIsFeedLive = useCallback((live: boolean) => {
    setIsFeedLiveState(live);
    busRef.current?.broadcast({
      type: 'FEED_CONFIG_SYNC',
      isFeedLive: live,
      tickIntervalMs: tickIntervalMsRef.current,
    });
  }, []);

  const setTickIntervalMs = useCallback((ms: number) => {
    setTickIntervalMsState(ms);
    busRef.current?.broadcast({
      type: 'FEED_CONFIG_SYNC',
      isFeedLive: isFeedLiveRef.current,
      tickIntervalMs: ms,
    });
  }, []);

  const setDrawingsForSymbol = useCallback(
    (
      symbol: string,
      next: ChartDrawing[] | ((prev: ChartDrawing[]) => ChartDrawing[])
    ) => {
      setDrawingsBySymbol((prev) => {
        const current = prev[symbol] ?? [];
        const updated = typeof next === 'function' ? next(current) : next;
        const merged = { ...prev, [symbol]: updated };
        try {
          localStorage.setItem(DRAWINGS_KEY, JSON.stringify(merged));
        } catch {
          // Ignore storage quota issues
        }
        busRef.current?.broadcast({
          type: 'DRAWINGS_SYNC',
          symbol,
          drawings: updated,
        });
        return merged;
      });
    },
    []
  );

  const evaluateAccountAgainstUpdates = useCallback(
    (updatedSymbols: { symbol: string; price: number }[], now: number) => {
      // Only the leader tab executes automated TP/SL/limit fills to avoid duplicate fills across tabs
      if (!isLeaderRef.current || updatedSymbols.length === 0) return;
      setTrading((prevTrading) => {
        let curState = prevTrading;
        const allEvents: string[] = [];
        for (const item of updatedSymbols) {
          const hasRelevant =
            curState.pendingOrders.some((o) => o.symbol === item.symbol) ||
            curState.positions.some(
              (p) => p.symbol === item.symbol && (p.takeProfit || p.stopLoss)
            ) ||
            curState.alerts.some((a) => !a.triggered && a.symbol === item.symbol);

          if (!hasRelevant) continue;
          const res = processPriceTickForAccount(curState, item.symbol, item.price, now);
          curState = res.state;
          if (res.events.length > 0) allEvents.push(...res.events);
        }
        if (allEvents.length > 0) {
          setTimeout(() => {
            allEvents.forEach((evt) => pushToast(evt, 'violet'));
          }, 0);
        }
        return curState;
      });
    },
    [pushToast]
  );

  const applyIncomingTicks = useCallback(
    (
      incoming: Record<string, MarketTick>,
      sources?: FeedSources,
      shouldBroadcast = false
    ) => {
      const keys = Object.keys(incoming);
      if (keys.length === 0) return;
      const now = Date.now();
      const updatedSymbols: { symbol: string; price: number }[] = [];
      const deltaForBroadcast: Record<string, MarketTick> = {};

      setTicks((prev) => {
        const next: Record<string, MarketTick> = { ...prev };
        for (const sym of keys) {
          const row = incoming[sym];
          const old = prev[sym];
          const dir: 'up' | 'down' | 'flat' =
            old && row.price > old.price
              ? 'up'
              : old && row.price < old.price
              ? 'down'
              : row.lastTickDir !== 'flat'
              ? row.lastTickDir
              : old?.lastTickDir ?? 'flat';
          const mergedRow: MarketTick = {
            ...old,
            ...row,
            lastTickDir: dir,
          };
          next[sym] = mergedRow;
          deltaForBroadcast[sym] = mergedRow;
          updatedSymbols.push({ symbol: sym, price: row.price });
        }
        return next;
      });

      if (sources) {
        setFeedSources(sources);
      }
      setFeedError(null);
      setIsLoadingTicks(false);
      setTickVersion((v) => v + 1);
      evaluateAccountAgainstUpdates(updatedSymbols, now);

      if (shouldBroadcast) {
        busRef.current?.broadcast({
          type: 'TICKS_UPDATE',
          ticks: Object.keys(deltaForBroadcast).length > 0 ? deltaForBroadcast : incoming,
          sources: sources ?? feedSourcesRef.current,
        });
      }
    },
    [evaluateAccountAgainstUpdates]
  );

  // Leader-only real live REST snapshot from /api/market/tickers (NSE NIFTY 50 + 50 Binance Spot pairs)
  const refreshTicksFromNetwork = useCallback(async () => {
    try {
      const res = await fetch('/api/market/tickers', { cache: 'no-store' });
      const data = (await res.json()) as {
        ticks?: Record<string, MarketTick>;
        sources?: FeedSources;
        error?: string;
      };
      if (!res.ok || !data.ticks) {
        throw new Error(data.error || `Market feed error (HTTP ${res.status})`);
      }

      applyIncomingTicks(data.ticks, data.sources, true);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Unable to reach live market feeds');
      setIsLoadingTicks(false);
    }
  }, [applyIncomingTicks]);

  useEffect(() => {
    refreshFromNetworkRef.current = refreshTicksFromNetwork;
  }, [refreshTicksFromNetwork]);

  // Public refresh trigger: leader fetches directly; followers delegate to leader via BroadcastChannel
  const refreshTicks = useCallback(async () => {
    if (busRef.current && !busRef.current.isLeader()) {
      busRef.current.broadcast({ type: 'REQUEST_REFRESH' });
      return;
    }
    await refreshTicksFromNetwork();
  }, [refreshTicksFromNetwork]);

  // Initialize BroadcastChannel multi-tab local sync bus & leader election
  useEffect(() => {
    const bus = createZaplineTabBus({
      onLeaderChange: (leader) => {
        isLeaderRef.current = leader;
        setIsLeaderTab(leader);
      },
      onMessage: (msg: ZaplineBroadcastMessage) => {
        switch (msg.type) {
          case 'TAB_HELLO': {
            if (isLeaderRef.current) {
              if (Object.keys(ticksRef.current).length > 0) {
                bus.broadcast({
                  type: 'TICKS_UPDATE',
                  ticks: ticksRef.current,
                  sources: feedSourcesRef.current,
                });
              }
              bus.broadcast({
                type: 'TRADING_STATE_SYNC',
                trading: tradingRef.current,
              });
              bus.broadcast({
                type: 'FAVORITES_SYNC',
                favorites: favoritesRef.current,
              });
              bus.broadcast({
                type: 'FEED_CONFIG_SYNC',
                isFeedLive: isFeedLiveRef.current,
                tickIntervalMs: tickIntervalMsRef.current,
              });
            }
            break;
          }
          case 'TICKS_UPDATE': {
            applyIncomingTicks(msg.ticks, msg.sources, false);
            break;
          }
          case 'TRADING_STATE_SYNC': {
            suppressTradingSyncRef.current = true;
            setTrading(msg.trading);
            break;
          }
          case 'FAVORITES_SYNC': {
            suppressFavoritesSyncRef.current = true;
            setFavorites(msg.favorites);
            break;
          }
          case 'FEED_CONFIG_SYNC': {
            setIsFeedLiveState(msg.isFeedLive);
            setTickIntervalMsState(msg.tickIntervalMs);
            break;
          }
          case 'DRAWINGS_SYNC': {
            setDrawingsBySymbol((prev) => ({
              ...prev,
              [msg.symbol]: msg.drawings,
            }));
            break;
          }
          case 'REQUEST_REFRESH': {
            if (isLeaderRef.current) {
              void refreshFromNetworkRef.current();
            }
            break;
          }
          default:
            break;
        }
      },
    });

    busRef.current = bus;
    return () => {
      bus.close();
      busRef.current = null;
    };
  }, [applyIncomingTicks]);

  // Leader-only initial fetch + periodic REST sync for NIFTY 50 and full 24h stats
  useEffect(() => {
    if (!isLeaderTab) return;

    let active = true;
    const run = async () => {
      if (!active) return;
      await refreshTicksFromNetwork();
    };
    void run();

    if (!isFeedLive) {
      return () => {
        active = false;
      };
    }

    const pollMs = Math.max(2500, tickIntervalMs * 2);
    const id = setInterval(() => {
      if (active) void refreshTicksFromNetwork();
    }, pollMs);

    return () => {
      active = false;
      clearInterval(id);
    };
  }, [isLeaderTab, isFeedLive, tickIntervalMs, refreshTicksFromNetwork]);

  // Leader-only real Binance Spot WebSocket stream (broadcasts ticks locally to all follower tabs)
  useEffect(() => {
    if (!isLeaderTab || !isFeedLive || typeof window === 'undefined') return;

    const streams = CRYPTO_SYMBOLS.map((s) => `${s.toLowerCase()}@miniTicker`).join('/');
    const wsUrl = `wss://data-stream.binance.vision/stream?streams=${streams}`;

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event: MessageEvent) => {
        try {
          const parsed = JSON.parse(String(event.data)) as {
            data?: {
              s?: string;
              c?: string;
              o?: string;
              h?: string;
              l?: string;
              q?: string;
              E?: number;
            };
          };
          const d = parsed.data;
          if (!d?.s || !d.c || !INSTRUMENT_MAP[d.s]) return;
          const price = Number(d.c);
          const open24h = Number(d.o);
          if (!Number.isFinite(price) || price <= 0) return;

          const change24h =
            Number.isFinite(open24h) && open24h > 0
              ? Number((((price - open24h) / open24h) * 100).toFixed(2))
              : ticksRef.current[d.s]?.change24h ?? 0;

          wsQueueRef.current[d.s] = {
            symbol: d.s,
            price,
            change24h,
            high24h: Number.isFinite(Number(d.h)) ? Number(d.h) : price,
            low24h: Number.isFinite(Number(d.l)) ? Number(d.l) : price,
            volume24h: Number.isFinite(Number(d.q)) ? Number(d.q) : 0,
            lastTickDir: 'flat',
            source: 'Binance Spot WS',
            updatedAt: d.E || Date.now(),
          };
        } catch {
          // Ignore malformed frame
        }
      };
      ws.onerror = () => {
        // Silently fall back to REST polling via /api/market/tickers
      };
    } catch {
      // Ignore WebSocket construction failures in restricted environments
    }

    const flushTimer = setInterval(() => {
      const batch = wsQueueRef.current;
      if (Object.keys(batch).length === 0) return;
      wsQueueRef.current = {};
      applyIncomingTicks(batch, undefined, true);
    }, Math.max(400, tickIntervalMs));

    return () => {
      clearInterval(flushTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [isLeaderTab, isFeedLive, tickIntervalMs, applyIncomingTicks]);

  const placeOrder = useCallback(
    (req: OrderRequest) => {
      const currentPrice = ticksRef.current[req.symbol]?.price ?? 0;
      if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
        const msg = 'Waiting for live market price feed before executing order.';
        pushToast(msg, 'red');
        return { ok: false, error: msg };
      }

      let outcome: { ok: boolean; error?: string; message?: string } = { ok: false };
      setTrading((prev) => {
        const res = execPlaceOrder(prev, req, currentPrice, Date.now());
        if (res.error) {
          outcome = { ok: false, error: res.error };
          return prev;
        }
        outcome = { ok: true, message: res.message };
        return res.state;
      });

      if (outcome.ok && outcome.message) {
        pushToast(outcome.message, req.side === 'buy' ? 'green' : 'red');
      } else if (outcome.error) {
        pushToast(outcome.error, 'red');
      }
      return outcome;
    },
    [pushToast]
  );

  const closePosition = useCallback(
    (positionId: string) => {
      setTrading((prev) => {
        const pos = prev.positions.find((p) => p.id === positionId);
        if (!pos) return prev;
        const price = ticksRef.current[pos.symbol]?.price ?? pos.entryPrice;
        const { state, realizedPnl } = execClosePosition(prev, positionId, price, Date.now());
        setTimeout(() => {
          pushToast(
            `Closed ${pos.symbol} (${realizedPnl >= 0 ? '+' : ''}${realizedPnl.toFixed(2)} ZAP)`,
            realizedPnl >= 0 ? 'green' : 'red'
          );
        }, 0);
        return state;
      });
    },
    [pushToast]
  );

  const cancelOrder = useCallback(
    (orderId: string) => {
      setTrading((prev) => execCancelPendingOrder(prev, orderId));
      pushToast('Pending order cancelled', 'violet');
    },
    [pushToast]
  );

  const addAlert = useCallback(
    (symbol: string, targetPrice: number) => {
      const currentPrice = ticksRef.current[symbol]?.price ?? targetPrice;
      setTrading((prev) => execAddPriceAlert(prev, symbol, targetPrice, currentPrice, Date.now()));
      pushToast(`Price alert set for ${symbol} @ ${targetPrice}`, 'violet');
    },
    [pushToast]
  );

  const removeAlert = useCallback((alertId: string) => {
    setTrading((prev) => execRemovePriceAlert(prev, alertId));
  }, []);

  const topUpBalance = useCallback(
    (amount: number) => {
      if (!Number.isFinite(amount) || amount <= 0) return;
      setTrading((prev) => ({ ...prev, balance: prev.balance + amount }));
      pushToast(`Deposited +${amount.toLocaleString()} virtual ZAP`, 'green');
    },
    [pushToast]
  );

  const resetAccount = useCallback(() => {
    const fresh: TradingState = {
      balance: INITIAL_ZAP_BALANCE,
      positions: [],
      pendingOrders: [],
      tradeHistory: [],
      alerts: [],
      walletConnected: true,
      walletAddress: '0x3f4a...9c7e',
    };
    setTrading(fresh);
    pushToast(`Account reset to ${INITIAL_ZAP_BALANCE.toLocaleString()} ZAP`, 'violet');
  }, [pushToast]);

  const toggleWalletConnection = useCallback(() => {
    setTrading((prev) => {
      const next = !prev.walletConnected;
      setTimeout(() => {
        pushToast(next ? 'Wallet connected: 0x3f4a...9c7e' : 'Wallet disconnected', 'violet');
      }, 0);
      return { ...prev, walletConnected: next };
    });
  }, [pushToast]);

  const toggleFavorite = useCallback((symbol: string) => {
    setFavorites((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [symbol, ...prev]
    );
  }, []);

  const metrics = useMemo(() => {
    const priceMap: Record<string, number> = {};
    for (const sym of Object.keys(ticks)) {
      priceMap[sym] = ticks[sym].price;
    }
    return computeAccountMetrics(trading, priceMap);
  }, [trading, ticks]);

  const value: TradingContextValue = {
    ticks,
    tickVersion,
    isLoadingTicks,
    feedError,
    feedSources,
    refreshTicks,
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
    topUpBalance,
    resetAccount,
    toggleWalletConnection,
    toasts,
    pushToast,
    dismissToast,
  };

  return (
    <TradingContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-md ${
                t.tone === 'green'
                  ? 'bg-[#09140c]/95 border-[#45b558]/50 text-[#e8fced]'
                  : t.tone === 'red'
                  ? 'bg-[#190909]/95 border-[#f03b2a]/50 text-[#feeceb]'
                  : 'bg-[#12091c]/95 border-[#9312ff]/50 text-[#f7f7f8]'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-[#8b8988] hover:text-white text-xs px-1"
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </TradingContext.Provider>
  );
}

export function useTrading() {
  const ctx = useContext(TradingContext);
  if (!ctx) throw new Error('useTrading must be used inside TradingProvider');
  return ctx;
}
