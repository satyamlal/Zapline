'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  TrendingUp,
  Minus,
  SeparatorVertical,
  ArrowUpRight,
  GitCommitHorizontal,
  Percent,
  Square,
  Pencil,
  Type,
  Ruler,
  Scale,
  Magnet,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Undo2,
  Trash2,
  BellPlus,
  Copy,
  RotateCcw,
  ArrowDownCircle,
  ArrowUpCircle,
} from 'lucide-react';
import {
  type Candle,
  type MarketInstrument,
  type TimeframeKey,
  computeHeikinAshi,
  formatPrice,
  formatCompact,
  getCandleCountdown,
  getTimeframeSeconds,
} from '@/lib/markets';
import {
  calcSMA,
  calcEMA,
  calcBollingerBands,
  calcVWAP,
  calcRSI,
  calcMACD,
} from '@/lib/indicators';
import {
  DRAWING_TOOLS,
  FIB_LEVELS,
  type ChartDrawing,
  type DrawingPoint,
  type DrawingToolType,
} from '@/lib/drawings';
import type { Position, PriceAlert } from '@/lib/trading';

export type ChartStyleType = 'candles' | 'hollow' | 'heikin' | 'line' | 'area' | 'bars';

export interface ActiveIndicators {
  sma20: boolean;
  ema50: boolean;
  bb: boolean;
  vwap: boolean;
  volume: boolean;
  rsi: boolean;
  macd: boolean;
}

interface ContextMenuState {
  x: number;
  y: number;
  price: number;
  timeIndex: number;
}

interface TextNoteDraft {
  x: number;
  y: number;
  point: DrawingPoint;
}

const TOOL_ICONS: Record<DrawingToolType, React.ReactNode> = {
  cursor: <Crosshair className="h-4 w-4" />,
  trendline: <TrendingUp className="h-4 w-4" />,
  hline: <Minus className="h-4 w-4" />,
  vline: <SeparatorVertical className="h-4 w-4" />,
  ray: <ArrowUpRight className="h-4 w-4" />,
  channel: <GitCommitHorizontal className="h-4 w-4" />,
  fib: <Percent className="h-4 w-4" />,
  rect: <Square className="h-4 w-4" />,
  brush: <Pencil className="h-4 w-4" />,
  text: <Type className="h-4 w-4" />,
  measure: <Ruler className="h-4 w-4" />,
  longshort: <Scale className="h-4 w-4" />,
};

const DRAWING_COLORS = ['#a020ff', '#45b558', '#f03b2a', '#38bdf8', '#f59e0b', '#f7f7f8'];

interface TradingChartCanvasProps {
  instrument: MarketInstrument;
  timeframe: TimeframeKey;
  candles: Candle[];
  chartStyle: ChartStyleType;
  indicators: ActiveIndicators;
  positions: Position[];
  alerts: PriceAlert[];
  drawings: ChartDrawing[];
  isLoading?: boolean;
  error?: string | null;
  feedSource?: string;
  onRetry?: () => void;
  onChangeDrawings: (next: ChartDrawing[]) => void;
  onQuickLimitOrder: (side: 'buy' | 'sell', price: number) => void;
  onAddAlert: (symbol: string, price: number) => void;
  onNotify: (msg: string, tone?: 'violet' | 'green' | 'red') => void;
}

export function TradingChartCanvas({
  instrument,
  timeframe,
  candles,
  chartStyle,
  indicators,
  positions,
  alerts,
  drawings,
  isLoading = false,
  error = null,
  feedSource,
  onRetry,
  onChangeDrawings,
  onQuickLimitOrder,
  onAddAlert,
  onNotify,
}: TradingChartCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeTool, setActiveTool] = useState<DrawingToolType>('cursor');
  const [drawColor, setDrawColor] = useState<string>('#a020ff');
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [drawingsHidden, setDrawingsHidden] = useState(false);
  const [drawingsLocked, setDrawingsLocked] = useState(false);
  const [logScale, setLogScale] = useState(false);
  const [size, setSize] = useState({ width: 820, height: 480 });

  // Viewport: visibleBars count and rightOffset (0 = pinned to latest bar)
  const [visibleBars, setVisibleBars] = useState(84);
  const [rightOffset, setRightOffset] = useState(5);

  // Interactive cursor & drawing draft state
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [draftPoints, setDraftPoints] = useState<DrawingPoint[]>([]);
  const [isPanning, setIsPanning] = useState(false);
  const [isBrushing, setIsBrushing] = useState(false);
  const panStartRef = useRef<{ x: number; startOffset: number } | null>(null);
  const brushPointsRef = useRef<DrawingPoint[]>([]);

  // Right-click context menu & inline text note popover
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [textDraft, setTextDraft] = useState<TextNoteDraft | null>(null);
  const [textInput, setTextInput] = useState('');

  // Live candle countdown ticking every 1s
  const [countdownText, setCountdownText] = useState('00:00');
  useEffect(() => {
    const tfSec = getTimeframeSeconds(timeframe);
    const updateTimer = () => {
      setCountdownText(getCandleCountdown(tfSec, Date.now()).formatted);
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [timeframe]);

  // Observe container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(280, Math.floor(entry.contentRect.width));
        const h = Math.max(280, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keyboard shortcuts for drawing tools (when not typing in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape') {
        setActiveTool('cursor');
        setDraftPoints([]);
        setContextMenu(null);
        setTextDraft(null);
        return;
      }
      const upper = e.key.toUpperCase();
      const matched = DRAWING_TOOLS.find((t) => t.shortcut.toUpperCase() === upper);
      if (matched) {
        setActiveTool(matched.id);
        setDraftPoints([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Computed display candles & indicators
  const displayCandles = useMemo(
    () => (chartStyle === 'heikin' ? computeHeikinAshi(candles) : candles),
    [candles, chartStyle]
  );

  const sma20 = useMemo(
    () => (indicators.sma20 ? calcSMA(candles, 20) : []),
    [candles, indicators.sma20]
  );
  const ema50 = useMemo(
    () => (indicators.ema50 ? calcEMA(candles, 50) : []),
    [candles, indicators.ema50]
  );
  const bb = useMemo(
    () => (indicators.bb ? calcBollingerBands(candles, 20, 2) : null),
    [candles, indicators.bb]
  );
  const vwap = useMemo(
    () => (indicators.vwap ? calcVWAP(candles) : []),
    [candles, indicators.vwap]
  );
  const rsi = useMemo(
    () => (indicators.rsi ? calcRSI(candles, 14) : []),
    [candles, indicators.rsi]
  );
  const macd = useMemo(
    () => (indicators.macd ? calcMACD(candles, 12, 26, 9) : null),
    [candles, indicators.macd]
  );

  const symbolDrawings = useMemo(
    () => drawings.filter((d) => d.symbol === instrument.symbol),
    [drawings, instrument.symbol]
  );

  // Compute plot layout geometry
  const layout = useMemo(() => {
    const rightAxisW = 78;
    const bottomAxisH = 26;
    const subPaneCount = (indicators.rsi ? 1 : 0) + (indicators.macd ? 1 : 0);
    const subPaneH = subPaneCount > 0 ? Math.min(82, Math.floor((size.height - bottomAxisH) * 0.2)) : 0;
    const totalSubH = subPaneCount * subPaneH;
    const plotW = Math.max(120, size.width - rightAxisW);
    const plotH = Math.max(140, size.height - bottomAxisH - totalSubH);

    const endIndex = displayCandles.length - 1 + rightOffset;
    const startIndex = endIndex - visibleBars;

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let maxVol = 1;

    const visStart = Math.max(0, Math.floor(startIndex));
    const visEnd = Math.min(displayCandles.length - 1, Math.ceil(endIndex));

    for (let i = visStart; i <= visEnd; i++) {
      const c = displayCandles[i];
      if (!c) continue;
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      if (c.volume > maxVol) maxVol = c.volume;
      if (bb) {
        if (bb.upper[i] !== null && (bb.upper[i] as number) > maxPrice) maxPrice = bb.upper[i] as number;
        if (bb.lower[i] !== null && (bb.lower[i] as number) < minPrice) minPrice = bb.lower[i] as number;
      }
    }

    if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || minPrice === maxPrice) {
      const base = displayCandles[displayCandles.length - 1]?.close ?? 100;
      minPrice = base * 0.98;
      maxPrice = base * 1.02;
    }

    const pad = (maxPrice - minPrice) * 0.1;
    minPrice = Math.max(0.00000001, minPrice - pad);
    maxPrice = maxPrice + pad;

    const indexToX = (idx: number) => ((idx - startIndex) / visibleBars) * plotW;
    const xToIndex = (x: number) => startIndex + (x / plotW) * visibleBars;

    const priceToY = (price: number) => {
      if (logScale) {
        const logMin = Math.log(minPrice);
        const logMax = Math.log(maxPrice);
        const ratio = (Math.log(Math.max(1e-9, price)) - logMin) / Math.max(1e-9, logMax - logMin);
        return plotH - ratio * plotH;
      }
      const ratio = (price - minPrice) / Math.max(1e-9, maxPrice - minPrice);
      return plotH - ratio * plotH;
    };

    const yToPrice = (y: number) => {
      const ratio = (plotH - y) / plotH;
      if (logScale) {
        const logMin = Math.log(minPrice);
        const logMax = Math.log(maxPrice);
        return Math.exp(logMin + ratio * (logMax - logMin));
      }
      return minPrice + ratio * (maxPrice - minPrice);
    };

    return {
      rightAxisW,
      bottomAxisH,
      subPaneH,
      plotW,
      plotH,
      startIndex,
      endIndex,
      visStart,
      visEnd,
      minPrice,
      maxPrice,
      maxVol,
      indexToX,
      xToIndex,
      priceToY,
      yToPrice,
    };
  }, [size, displayCandles, visibleBars, rightOffset, indicators.rsi, indicators.macd, bb, logScale]);

  // Snap point to nearest candle OHLC when Magnet Mode is enabled
  const mapPointerToChartPoint = useCallback(
    (clientX: number, clientY: number): { x: number; y: number; point: DrawingPoint } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(layout.plotW, clientX - rect.left));
      const y = Math.max(0, Math.min(layout.plotH, clientY - rect.top));
      let timeIndex = layout.xToIndex(x);
      let price = layout.yToPrice(y);

      if (magnetEnabled) {
        const nearestIdx = Math.max(0, Math.min(displayCandles.length - 1, Math.round(timeIndex)));
        const bar = displayCandles[nearestIdx];
        if (bar) {
          timeIndex = nearestIdx;
          const candidates = [bar.open, bar.high, bar.low, bar.close];
          let best = candidates[0];
          let bestDist = Math.abs(price - best);
          for (const cand of candidates) {
            const d = Math.abs(price - cand);
            if (d < bestDist) {
              bestDist = d;
              best = cand;
            }
          }
          price = best;
        }
      }

      return { x, y, point: { timeIndex, price } };
    },
    [layout, magnetEnabled, displayCandles]
  );

  // Render full chart onto high-DPI HTML5 canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Background
    ctx.fillStyle = '#06030b';
    ctx.fillRect(0, 0, size.width, size.height);

    const { plotW, plotH, rightAxisW, bottomAxisH, subPaneH } = layout;

    // 2. Grid lines (price + time)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    const priceTicks = 7;
    const tickTop = 14;
    const tickBottom = plotH - 12;
    for (let i = 0; i <= priceTicks; i++) {
      const y = Math.round(tickTop + ((tickBottom - tickTop) / priceTicks) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(plotW, y);
      ctx.stroke();

      const price = layout.yToPrice(y);
      ctx.fillStyle = '#8b8988';
      ctx.font = '11px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(price, instrument.decimals), plotW + 8, y + 3.5);
    }

    const barSpacing = plotW / Math.max(10, visibleBars);
    const labelEvery = Math.max(4, Math.round(92 / Math.max(2, barSpacing)));

    for (let i = layout.visStart; i <= layout.visEnd; i++) {
      if (i % labelEvery !== 0) continue;
      const c = displayCandles[i];
      if (!c) continue;
      const x = Math.round(layout.indexToX(i)) + 0.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size.height - bottomAxisH);
      ctx.stroke();

      const dt = new Date(c.time * 1000);
      const label =
        timeframe === '1D' || timeframe === '1W'
          ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          : timeframe === '1s'
          ? dt.toLocaleTimeString('en-US', { hour12: false, minute: '2-digit', second: '2-digit' })
          : dt.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });

      ctx.fillStyle = '#8b8988';
      ctx.font = '10px var(--font-mono), monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, size.height - 8);
    }

    // Clip to main price plot area
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, plotW, plotH);
    ctx.clip();

    // 3. Volume Histogram (bottom 18% of price pane)
    if (indicators.volume) {
      const volMaxH = plotH * 0.18;
      const w = Math.max(1.5, barSpacing * 0.62);
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const c = displayCandles[i];
        if (!c) continue;
        const x = layout.indexToX(i);
        const vh = (c.volume / layout.maxVol) * volMaxH;
        const bull = c.close >= c.open;
        ctx.fillStyle = bull ? 'rgba(69, 181, 88, 0.22)' : 'rgba(240, 59, 42, 0.22)';
        ctx.fillRect(x - w / 2, plotH - vh, w, vh);
      }
    }

    // 4. Bollinger Bands fill & lines
    if (bb) {
      ctx.beginPath();
      let started = false;
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const u = bb.upper[i];
        if (u === null) continue;
        const x = layout.indexToX(i);
        const y = layout.priceToY(u);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      for (let i = layout.visEnd; i >= layout.visStart; i--) {
        const l = bb.lower[i];
        if (l === null) continue;
        ctx.lineTo(layout.indexToX(i), layout.priceToY(l));
      }
      if (started) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(147, 18, 255, 0.08)';
        ctx.fill();
      }

      const drawSeries = (arr: (number | null)[], color: string, dashed = false) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        if (dashed) ctx.setLineDash([4, 3]);
        ctx.beginPath();
        let s = false;
        for (let i = layout.visStart; i <= layout.visEnd; i++) {
          const val = arr[i];
          if (val === null || val === undefined) continue;
          const x = layout.indexToX(i);
          const y = layout.priceToY(val);
          if (!s) {
            ctx.moveTo(x, y);
            s = true;
          } else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };

      drawSeries(bb.upper, 'rgba(160, 32, 255, 0.65)');
      drawSeries(bb.middle, 'rgba(247, 247, 248, 0.35)', true);
      drawSeries(bb.lower, 'rgba(160, 32, 255, 0.65)');
    }

    // 5. Price Series Rendering (Candles / Hollow / Heikin / Bars / Line / Area)
    if (chartStyle === 'line' || chartStyle === 'area') {
      ctx.beginPath();
      let firstX = 0;
      let lastX = 0;
      let started = false;
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const c = displayCandles[i];
        if (!c) continue;
        const x = layout.indexToX(i);
        const y = layout.priceToY(c.close);
        if (!started) {
          ctx.moveTo(x, y);
          firstX = x;
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
        lastX = x;
      }
      ctx.strokeStyle = '#a020ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (chartStyle === 'area' && started) {
        ctx.lineTo(lastX, plotH);
        ctx.lineTo(firstX, plotH);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, 0, 0, plotH);
        grad.addColorStop(0, 'rgba(147, 18, 255, 0.38)');
        grad.addColorStop(1, 'rgba(147, 18, 255, 0.01)');
        ctx.fillStyle = grad;
        ctx.fill();
      }
    } else {
      const candleW = Math.max(2, Math.min(18, barSpacing * 0.68));
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const c = displayCandles[i];
        if (!c) continue;
        const x = layout.indexToX(i);
        const yOpen = layout.priceToY(c.open);
        const yClose = layout.priceToY(c.close);
        const yHigh = layout.priceToY(c.high);
        const yLow = layout.priceToY(c.low);
        const bull = c.close >= c.open;
        const color = bull ? '#45b558' : '#f03b2a';

        if (chartStyle === 'bars') {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x, yHigh);
          ctx.lineTo(x, yLow);
          ctx.moveTo(x - candleW * 0.5, yOpen);
          ctx.lineTo(x, yOpen);
          ctx.moveTo(x, yClose);
          ctx.lineTo(x + candleW * 0.5, yClose);
          ctx.stroke();
        } else {
          // Wick
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, yHigh);
          ctx.lineTo(x, yLow);
          ctx.stroke();

          // Body
          const top = Math.min(yOpen, yClose);
          const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
          if (chartStyle === 'hollow' && bull) {
            ctx.fillStyle = '#06030b';
            ctx.fillRect(x - candleW / 2, top, candleW, bodyH);
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.2;
            ctx.strokeRect(x - candleW / 2, top, candleW, bodyH);
          } else {
            ctx.fillStyle = color;
            ctx.fillRect(x - candleW / 2, top, candleW, bodyH);
          }
        }
      }
    }

    // 6. Overlay Line Indicators (SMA20, EMA50, VWAP)
    const drawOverlay = (arr: (number | null)[], color: string) => {
      if (arr.length === 0) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let started = false;
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const val = arr[i];
        if (val === null || val === undefined) continue;
        const x = layout.indexToX(i);
        const y = layout.priceToY(val);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    if (indicators.sma20) drawOverlay(sma20, '#38bdf8');
    if (indicators.ema50) drawOverlay(ema50, '#f59e0b');
    if (indicators.vwap) drawOverlay(vwap, '#e879f9');

    // 7. Open Position Lines & Price Alerts on Chart
    for (const pos of positions) {
      if (pos.symbol !== instrument.symbol) continue;
      const yEntry = layout.priceToY(pos.entryPrice);
      const posColor = pos.side === 'buy' ? '#45b558' : '#f03b2a';
      ctx.save();
      ctx.strokeStyle = posColor;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(0, yEntry);
      ctx.lineTo(plotW, yEntry);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = posColor;
      const tag = `${pos.side === 'buy' ? 'LONG' : 'SHORT'} ${pos.quantity} @ ${formatPrice(pos.entryPrice, instrument.decimals)}`;
      const tw = ctx.measureText(tag).width + 12;
      ctx.fillRect(8, yEntry - 18, tw, 16);
      ctx.fillStyle = '#06030b';
      ctx.font = '600 10px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText(tag, 14, yEntry - 6.5);
      ctx.restore();
    }

    for (const alert of alerts) {
      if (alert.symbol !== instrument.symbol || alert.triggered) continue;
      const yA = layout.priceToY(alert.targetPrice);
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, yA);
      ctx.lineTo(plotW, yA);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.9)';
      const tag = `ALERT ${formatPrice(alert.targetPrice, instrument.decimals)}`;
      const tw = ctx.measureText(tag).width + 10;
      ctx.fillRect(plotW - tw - 8, yA - 17, tw, 15);
      ctx.fillStyle = '#06030b';
      ctx.font = '600 10px var(--font-mono), monospace';
      ctx.fillText(tag, plotW - tw - 3, yA - 6);
      ctx.restore();
    }

    // 8. User Drawings + Active Draft Preview
    const renderDrawing = (d: ChartDrawing, isPreview = false) => {
      if (d.points.length === 0) return;
      ctx.save();
      ctx.strokeStyle = d.color;
      ctx.fillStyle = d.color;
      ctx.lineWidth = isPreview ? 1.5 : 1.8;
      if (isPreview) ctx.setLineDash([4, 3]);

      const pts = d.points.map((p) => ({
        x: layout.indexToX(p.timeIndex),
        y: layout.priceToY(p.price),
        raw: p,
      }));

      switch (d.tool) {
        case 'hline': {
          const y = pts[0].y;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(plotW, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = d.color;
          const lbl = formatPrice(pts[0].raw.price, instrument.decimals);
          ctx.font = '600 10px var(--font-mono), monospace';
          const tw = ctx.measureText(lbl).width + 10;
          ctx.fillRect(plotW - tw - 4, y - 9, tw, 18);
          ctx.fillStyle = '#06030b';
          ctx.textAlign = 'left';
          ctx.fillText(lbl, plotW - tw + 1, y + 3.5);
          break;
        }
        case 'vline': {
          const x = pts[0].x;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, plotH);
          ctx.stroke();
          break;
        }
        case 'trendline': {
          if (pts.length < 2) break;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.stroke();
          // Anchor nodes
          ctx.setLineDash([]);
          for (const pt of [pts[0], pts[1]]) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'ray': {
          if (pts.length < 2) break;
          const dx = pts[1].x - pts[0].x;
          const dy = pts[1].y - pts[0].y;
          const scaleFactor = Math.abs(dx) > 0.1 ? (plotW * 2) / Math.hypot(dx, dy) : 0;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[0].x + dx * scaleFactor, pts[0].y + dy * scaleFactor);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, 3.5, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'channel': {
          if (pts.length < 2) break;
          const offsetY = 38;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[1].x, pts[1].y - offsetY);
          ctx.lineTo(pts[0].x, pts[0].y - offsetY);
          ctx.closePath();
          ctx.fillStyle = `${d.color}22`;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.moveTo(pts[0].x, pts[0].y - offsetY);
          ctx.lineTo(pts[1].x, pts[1].y - offsetY);
          ctx.stroke();

          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y - offsetY / 2);
          ctx.lineTo(pts[1].x, pts[1].y - offsetY / 2);
          ctx.stroke();
          break;
        }
        case 'fib': {
          if (pts.length < 2) break;
          const xLeft = Math.min(pts[0].x, pts[1].x);
          const xRight = Math.max(pts[0].x, pts[1].x, xLeft + 140);
          const p1 = pts[0].raw.price;
          const p2 = pts[1].raw.price;
          const diff = p2 - p1;

          for (const lvl of FIB_LEVELS) {
            const p = p2 - diff * lvl.ratio;
            const y = layout.priceToY(p);
            ctx.strokeStyle = lvl.color;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(xLeft, y);
            ctx.lineTo(xRight, y);
            ctx.stroke();

            ctx.fillStyle = lvl.color;
            ctx.font = '10px var(--font-mono), monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`${lvl.label} (${formatPrice(p, instrument.decimals)})`, xLeft + 4, y - 3);
          }
          break;
        }
        case 'rect': {
          if (pts.length < 2) break;
          const rx = Math.min(pts[0].x, pts[1].x);
          const ry = Math.min(pts[0].y, pts[1].y);
          const rw = Math.abs(pts[1].x - pts[0].x);
          const rh = Math.abs(pts[1].y - pts[0].y);
          ctx.fillStyle = `${d.color}26`;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
          break;
        }
        case 'brush': {
          if (pts.length < 2) break;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
          break;
        }
        case 'text': {
          const text = d.label || 'Note';
          ctx.setLineDash([]);
          ctx.font = '600 12px var(--font-inter), sans-serif';
          const tw = ctx.measureText(text).width + 14;
          ctx.fillStyle = 'rgba(18, 9, 28, 0.92)';
          ctx.fillRect(pts[0].x, pts[0].y - 22, tw, 22);
          ctx.strokeStyle = d.color;
          ctx.strokeRect(pts[0].x, pts[0].y - 22, tw, 22);
          ctx.fillStyle = '#f7f7f8';
          ctx.textAlign = 'left';
          ctx.fillText(text, pts[0].x + 7, pts[0].y - 7);
          break;
        }
        case 'measure': {
          if (pts.length < 2) break;
          const rx = Math.min(pts[0].x, pts[1].x);
          const ry = Math.min(pts[0].y, pts[1].y);
          const rw = Math.abs(pts[1].x - pts[0].x);
          const rh = Math.abs(pts[1].y - pts[0].y);
          const delta = pts[1].raw.price - pts[0].raw.price;
          const pct = (delta / Math.max(1e-8, pts[0].raw.price)) * 100;
          const bars = Math.abs(Math.round(pts[1].raw.timeIndex - pts[0].raw.timeIndex));
          const isUp = delta >= 0;

          ctx.fillStyle = isUp ? 'rgba(69, 181, 88, 0.18)' : 'rgba(240, 59, 42, 0.18)';
          ctx.strokeStyle = isUp ? '#45b558' : '#f03b2a';
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);

          const label = `${isUp ? '+' : ''}${formatPrice(delta, instrument.decimals)} (${isUp ? '+' : ''}${pct.toFixed(2)}%) · ${bars} bars`;
          ctx.font = '600 11px var(--font-mono), monospace';
          const tw = ctx.measureText(label).width + 14;
          const lx = rx + rw / 2 - tw / 2;
          const ly = ry - 24 > 6 ? ry - 24 : ry + rh + 6;
          ctx.fillStyle = isUp ? '#45b558' : '#f03b2a';
          ctx.fillRect(lx, ly, tw, 20);
          ctx.fillStyle = '#06030b';
          ctx.textAlign = 'left';
          ctx.fillText(label, lx + 7, ly + 13.5);
          break;
        }
        case 'longshort': {
          if (pts.length < 2) break;
          const entry = pts[0].raw.price;
          const target = pts[1].raw.price;
          const isLong = target >= entry;
          const reward = Math.abs(target - entry);
          const stop = isLong ? entry - reward * 0.5 : entry + reward * 0.5;
          const xLeft = Math.min(pts[0].x, pts[1].x);
          const width = Math.max(110, Math.abs(pts[1].x - pts[0].x));
          const yEntry = layout.priceToY(entry);
          const yTarget = layout.priceToY(target);
          const yStop = layout.priceToY(stop);

          // Target Profit zone (green)
          ctx.fillStyle = 'rgba(69, 181, 88, 0.22)';
          ctx.fillRect(xLeft, Math.min(yEntry, yTarget), width, Math.abs(yTarget - yEntry));
          ctx.strokeStyle = '#45b558';
          ctx.strokeRect(xLeft, Math.min(yEntry, yTarget), width, Math.abs(yTarget - yEntry));

          // Stop Loss zone (red)
          ctx.fillStyle = 'rgba(240, 59, 42, 0.22)';
          ctx.fillRect(xLeft, Math.min(yEntry, yStop), width, Math.abs(yStop - yEntry));
          ctx.strokeStyle = '#f03b2a';
          ctx.strokeRect(xLeft, Math.min(yEntry, yStop), width, Math.abs(yStop - yEntry));

          // Label
          ctx.font = '600 10px var(--font-mono), monospace';
          ctx.fillStyle = '#f7f7f8';
          ctx.textAlign = 'left';
          ctx.fillText(
            `${isLong ? 'LONG' : 'SHORT'} R:R 2.00 · Target ${formatPrice(target, instrument.decimals)}`,
            xLeft + 6,
            Math.min(yEntry, yTarget) + 13
          );
          break;
        }
      }
      ctx.restore();
    };

    if (!drawingsHidden) {
      for (const d of symbolDrawings) renderDrawing(d, false);
    }

    // Active rubber-band preview while drawing
    if (activeTool !== 'cursor' && draftPoints.length > 0 && hoverPos) {
      const hoverPoint: DrawingPoint = {
        timeIndex: layout.xToIndex(hoverPos.x),
        price: layout.yToPrice(hoverPos.y),
      };
      renderDrawing(
        {
          id: 'draft',
          symbol: instrument.symbol,
          tool: activeTool,
          points: activeTool === 'brush' ? draftPoints : [...draftPoints, hoverPoint],
          color: drawColor,
        },
        true
      );
    }

    // 9. Live Price Line + Right Axis Live Price Badge & Countdown Timer
    const lastCandle = displayCandles[displayCandles.length - 1];
    if (lastCandle) {
      const yLast = layout.priceToY(lastCandle.close);
      const bull = lastCandle.close >= lastCandle.open;
      const liveColor = bull ? '#45b558' : '#f03b2a';

      ctx.save();
      ctx.strokeStyle = liveColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(0, yLast);
      ctx.lineTo(plotW, yLast);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // End main plot clip

    // Draw right-axis live price + countdown badge outside plot clip
    if (lastCandle) {
      const yLast = Math.max(18, Math.min(plotH - 22, layout.priceToY(lastCandle.close)));
      const bull = lastCandle.close >= lastCandle.open;
      const liveColor = bull ? '#45b558' : '#f03b2a';
      ctx.fillStyle = liveColor;
      ctx.fillRect(plotW + 1, yLast - 10, rightAxisW - 2, 32);
      ctx.fillStyle = '#05030a';
      ctx.font = '700 10.5px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(lastCandle.close, instrument.decimals), plotW + 6, yLast + 2);
      ctx.font = '600 9.5px var(--font-mono), monospace';
      ctx.fillText(countdownText, plotW + 6, yLast + 16);
    }

    // 10. Sub-panes (RSI / MACD)
    let subTop = plotH;
    if (indicators.rsi) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(0, subTop + 0.5);
      ctx.lineTo(size.width, subTop + 0.5);
      ctx.stroke();

      const y70 = subTop + subPaneH * 0.3;
      const y30 = subTop + subPaneH * 0.7;
      ctx.strokeStyle = 'rgba(147, 18, 255, 0.28)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, y70);
      ctx.lineTo(plotW, y70);
      ctx.moveTo(0, y30);
      ctx.lineTo(plotW, y30);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const val = rsi[i];
        if (val === null || val === undefined) continue;
        const x = layout.indexToX(i);
        const y = subTop + subPaneH - (val / 100) * subPaneH;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else ctx.lineTo(x, y);
      }
      ctx.stroke();

      const latestRsi = rsi[rsi.length - 1];
      ctx.fillStyle = '#c084fc';
      ctx.font = '600 10px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `RSI(14) ${latestRsi !== null && latestRsi !== undefined ? latestRsi.toFixed(1) : '--'}`,
        8,
        subTop + 14
      );
      ctx.fillStyle = '#8b8988';
      ctx.fillText('70', plotW + 8, y70 + 3);
      ctx.fillText('30', plotW + 8, y30 + 3);
      subTop += subPaneH;
    }

    if (indicators.macd && macd) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(0, subTop + 0.5);
      ctx.lineTo(size.width, subTop + 0.5);
      ctx.stroke();

      let maxAbs = 0.0001;
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const m = macd.macd[i];
        const s = macd.signal[i];
        if (m !== null && m !== undefined) maxAbs = Math.max(maxAbs, Math.abs(m));
        if (s !== null && s !== undefined) maxAbs = Math.max(maxAbs, Math.abs(s));
      }
      const midY = subTop + subPaneH / 2;
      const toY = (v: number) => midY - (v / (maxAbs * 1.25)) * (subPaneH * 0.45);

      const barW = Math.max(1.5, barSpacing * 0.55);
      for (let i = layout.visStart; i <= layout.visEnd; i++) {
        const h = macd.histogram[i];
        if (h === null || h === undefined) continue;
        const x = layout.indexToX(i);
        const y = toY(h);
        ctx.fillStyle = h >= 0 ? 'rgba(69, 181, 88, 0.55)' : 'rgba(240, 59, 42, 0.55)';
        ctx.fillRect(x - barW / 2, Math.min(midY, y), barW, Math.max(1, Math.abs(y - midY)));
      }

      const drawSubLine = (arr: (number | null)[], color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        let st = false;
        for (let i = layout.visStart; i <= layout.visEnd; i++) {
          const val = arr[i];
          if (val === null || val === undefined) continue;
          const x = layout.indexToX(i);
          const y = toY(val);
          if (!st) {
            ctx.moveTo(x, y);
            st = true;
          } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      drawSubLine(macd.macd, '#38bdf8');
      drawSubLine(macd.signal, '#f59e0b');

      ctx.fillStyle = '#38bdf8';
      ctx.font = '600 10px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText('MACD(12,26,9)', 8, subTop + 14);
    }

    // 11. Axis divider borders
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotW + 0.5, 0);
    ctx.lineTo(plotW + 0.5, size.height);
    ctx.moveTo(0, size.height - bottomAxisH + 0.5);
    ctx.lineTo(size.width, size.height - bottomAxisH + 0.5);
    ctx.stroke();

    // 12. Interactive Crosshair
    if (hoverPos && hoverPos.x <= plotW && hoverPos.y <= plotH) {
      ctx.save();
      ctx.strokeStyle = 'rgba(247, 247, 248, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hoverPos.x, 0);
      ctx.lineTo(hoverPos.x, size.height - bottomAxisH);
      ctx.moveTo(0, hoverPos.y);
      ctx.lineTo(plotW, hoverPos.y);
      ctx.stroke();
      ctx.restore();

      const hPrice = layout.yToPrice(hoverPos.y);
      ctx.fillStyle = '#241736';
      ctx.fillRect(plotW + 1, hoverPos.y - 9, rightAxisW - 2, 18);
      ctx.fillStyle = '#f7f7f8';
      ctx.font = '600 10px var(--font-mono), monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(hPrice, instrument.decimals), plotW + 6, hoverPos.y + 3.5);
    }
  }, [
    size,
    layout,
    displayCandles,
    chartStyle,
    indicators,
    sma20,
    ema50,
    bb,
    vwap,
    rsi,
    macd,
    positions,
    alerts,
    symbolDrawings,
    drawingsHidden,
    activeTool,
    draftPoints,
    hoverPos,
    drawColor,
    instrument.decimals,
    instrument.symbol,
    timeframe,
    visibleBars,
    countdownText,
  ]);

  // Hovered candle OHLCV readout
  const hoveredCandle = useMemo(() => {
    if (displayCandles.length === 0) return null;
    if (!hoverPos) return displayCandles[displayCandles.length - 1];
    const idx = Math.max(0, Math.min(displayCandles.length - 1, Math.round(layout.xToIndex(hoverPos.x))));
    return displayCandles[idx] ?? displayCandles[displayCandles.length - 1];
  }, [displayCandles, hoverPos, layout]);

  // Mouse handlers on canvas
  const handlePointerDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return; // Only left click
    setContextMenu(null);
    const mapped = mapPointerToChartPoint(e.clientX, e.clientY);
    if (!mapped) return;

    if (activeTool === 'cursor') {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, startOffset: rightOffset };
      return;
    }

    if (drawingsLocked) {
      onNotify('Drawings are locked. Unlock toolbar to add new annotations.', 'violet');
      return;
    }

    if (activeTool === 'brush') {
      setIsBrushing(true);
      brushPointsRef.current = [mapped.point];
      setDraftPoints([mapped.point]);
      return;
    }

    if (activeTool === 'text') {
      setTextDraft({
        x: Math.min(layout.plotW - 190, Math.max(10, mapped.x)),
        y: Math.min(layout.plotH - 60, Math.max(10, mapped.y)),
        point: mapped.point,
      });
      setTextInput('');
      return;
    }

    const def = DRAWING_TOOLS.find((t) => t.id === activeTool);
    if (!def) return;

    if (def.clicksNeeded === 1) {
      const created: ChartDrawing = {
        id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: instrument.symbol,
        tool: activeTool,
        points: [mapped.point],
        color: drawColor,
      };
      onChangeDrawings([...drawings, created]);
      setActiveTool('cursor');
      return;
    }

    if (draftPoints.length === 0) {
      setDraftPoints([mapped.point]);
    } else {
      const created: ChartDrawing = {
        id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: instrument.symbol,
        tool: activeTool,
        points: [draftPoints[0], mapped.point],
        color: drawColor,
      };
      onChangeDrawings([...drawings, created]);
      setDraftPoints([]);
      setActiveTool('cursor');
    }
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHoverPos({ x, y });

    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const barPx = layout.plotW / Math.max(10, visibleBars);
      const deltaBars = Math.round(dx / Math.max(2, barPx));
      const nextOffset = Math.max(-displayCandles.length + 15, Math.min(40, panStartRef.current.startOffset - deltaBars));
      setRightOffset(nextOffset);
      return;
    }

    if (isBrushing) {
      const mapped = mapPointerToChartPoint(e.clientX, e.clientY);
      if (mapped) {
        brushPointsRef.current = [...brushPointsRef.current, mapped.point];
        setDraftPoints(brushPointsRef.current);
      }
    }
  };

  const handlePointerUp = () => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
    }
    if (isBrushing) {
      setIsBrushing(false);
      if (brushPointsRef.current.length >= 2) {
        const created: ChartDrawing = {
          id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          symbol: instrument.symbol,
          tool: 'brush',
          points: brushPointsRef.current,
          color: drawColor,
        };
        onChangeDrawings([...drawings, created]);
      }
      brushPointsRef.current = [];
      setDraftPoints([]);
      setActiveTool('cursor');
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 1.12 : 0.89;
    setVisibleBars((prev) => Math.max(20, Math.min(220, Math.round(prev * delta))));
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const mapped = mapPointerToChartPoint(e.clientX, e.clientY);
    if (!mapped) return;
    const menuW = 248;
    const menuH = 290;
    const clampedX = Math.max(8, Math.min(size.width - menuW - 8, mapped.x));
    const clampedY = Math.max(8, Math.min(size.height - menuH - 8, mapped.y));
    setContextMenu({
      x: clampedX,
      y: clampedY,
      price: Number(mapped.point.price.toFixed(instrument.decimals)),
      timeIndex: mapped.point.timeIndex,
    });
  };

  const handleSubmitTextNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textDraft || !textInput.trim()) {
      setTextDraft(null);
      return;
    }
    const created: ChartDrawing = {
      id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol: instrument.symbol,
      tool: 'text',
      points: [textDraft.point],
      color: drawColor,
      label: textInput.trim(),
    };
    onChangeDrawings([...drawings, created]);
    setTextDraft(null);
    setTextInput('');
    setActiveTool('cursor');
  };

  const undoLastDrawing = () => {
    const idx = [...drawings].reverse().findIndex((d) => d.symbol === instrument.symbol);
    if (idx === -1) return;
    const actualIdx = drawings.length - 1 - idx;
    const copy = drawings.slice();
    copy.splice(actualIdx, 1);
    onChangeDrawings(copy);
  };

  const clearSymbolDrawings = () => {
    onChangeDrawings(drawings.filter((d) => d.symbol !== instrument.symbol));
    onNotify(`Cleared drawings on ${instrument.displaySymbol}`, 'violet');
  };

  const resetChartView = () => {
    setVisibleBars(84);
    setRightOffset(5);
  };

  const activeToolDef = DRAWING_TOOLS.find((t) => t.id === activeTool);

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#06030b]">
      {/* Left Vertical TradingView 12-Tool Drawing Toolbar */}
      <aside
        aria-label="Chart Drawing Tools"
        className="flex w-10 shrink-0 flex-col items-center justify-between border-r border-white/10 bg-[#090512] py-1.5 select-none overflow-y-auto"
      >
        <div className="flex flex-col items-center gap-0.5">
          {DRAWING_TOOLS.map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setActiveTool(tool.id);
                  setDraftPoints([]);
                  setContextMenu(null);
                }}
                aria-label={`${tool.label} (${tool.shortcut})`}
                aria-pressed={active}
                title={`${tool.label} [${tool.shortcut}] — ${tool.description}`}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-all ${
                  active
                    ? 'bg-gradient-to-br from-[#a020ff] to-[#7a1cf8] text-white shadow-[0_0_12px_rgba(147,18,255,0.65)]'
                    : 'text-[#8b8988] hover:bg-white/[0.06] hover:text-[#f7f7f8]'
                }`}
              >
                {TOOL_ICONS[tool.id]}
              </button>
            );
          })}

          <div className="my-0.5 h-px w-6 bg-white/10" />

          {/* Color Swatch Cycling Button */}
          <button
            type="button"
            onClick={() => {
              const nextIdx = (DRAWING_COLORS.indexOf(drawColor) + 1) % DRAWING_COLORS.length;
              setDrawColor(DRAWING_COLORS[nextIdx]);
            }}
            aria-label="Cycle drawing color"
            title="Cycle drawing color"
            className="flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-white/[0.03] hover:border-white/30"
          >
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: drawColor }} />
          </button>

          {/* Magnet Snap */}
          <button
            type="button"
            onClick={() => setMagnetEnabled((v) => !v)}
            aria-label="Toggle OHLC Magnet Snap"
            aria-pressed={magnetEnabled}
            title="Magnet Mode (Snap to Candle OHLC)"
            className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
              magnetEnabled
                ? 'bg-[#9312ff]/25 text-[#c86dff]'
                : 'text-[#8b8988] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Magnet className="h-3.5 w-3.5" />
          </button>

          {/* Lock Drawings */}
          <button
            type="button"
            onClick={() => setDrawingsLocked((v) => !v)}
            aria-label="Toggle Lock Drawings"
            aria-pressed={drawingsLocked}
            title={drawingsLocked ? 'Unlock Drawings' : 'Lock Drawings'}
            className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
              drawingsLocked
                ? 'bg-[#9312ff]/25 text-[#c86dff]'
                : 'text-[#8b8988] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            {drawingsLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </button>

          {/* Hide / Show Drawings */}
          <button
            type="button"
            onClick={() => setDrawingsHidden((v) => !v)}
            aria-label="Toggle Drawings Visibility"
            aria-pressed={drawingsHidden}
            title={drawingsHidden ? 'Show Drawings' : 'Hide Drawings'}
            className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
              drawingsHidden
                ? 'bg-[#9312ff]/25 text-[#c86dff]'
                : 'text-[#8b8988] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            {drawingsHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>

          {/* Undo */}
          <button
            type="button"
            onClick={undoLastDrawing}
            disabled={symbolDrawings.length === 0}
            aria-label="Undo last drawing"
            title="Undo Last Drawing"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#8b8988] hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>

          {/* Clear All */}
          <button
            type="button"
            onClick={clearSymbolDrawings}
            disabled={symbolDrawings.length === 0}
            aria-label="Clear all drawings on symbol"
            title="Remove All Drawings"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#8b8988] hover:bg-[#f03b2a]/15 hover:text-[#f03b2a] disabled:opacity-30"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>

      {/* Main Chart Viewport */}
      <div ref={containerRef} className="relative flex-1 overflow-hidden">
        {/* OHLCV Floating Legend + Active Tool Hint */}
        <div className="pointer-events-none absolute left-3 right-[86px] top-2 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular">
          <span className="font-display font-bold text-[#f7f7f8] text-xs">
            {instrument.displaySymbol}
          </span>
          <span className="text-[#8b8988]">{timeframe}</span>
          {hoveredCandle && (
            <>
              <span>
                <span className="text-[#8b8988]">O </span>
                <span className={hoveredCandle.close >= hoveredCandle.open ? 'text-[#45b558]' : 'text-[#f03b2a]'}>
                  {formatPrice(hoveredCandle.open, instrument.decimals)}
                </span>
              </span>
              <span>
                <span className="text-[#8b8988]">H </span>
                <span className={hoveredCandle.close >= hoveredCandle.open ? 'text-[#45b558]' : 'text-[#f03b2a]'}>
                  {formatPrice(hoveredCandle.high, instrument.decimals)}
                </span>
              </span>
              <span>
                <span className="text-[#8b8988]">L </span>
                <span className={hoveredCandle.close >= hoveredCandle.open ? 'text-[#45b558]' : 'text-[#f03b2a]'}>
                  {formatPrice(hoveredCandle.low, instrument.decimals)}
                </span>
              </span>
              <span>
                <span className="text-[#8b8988]">C </span>
                <span className={hoveredCandle.close >= hoveredCandle.open ? 'text-[#45b558]' : 'text-[#f03b2a]'}>
                  {formatPrice(hoveredCandle.close, instrument.decimals)}
                </span>
              </span>
              <span>
                <span className="text-[#8b8988]">Vol </span>
                <span className="text-[#c9c7cc]">{formatCompact(hoveredCandle.volume)}</span>
              </span>
            </>
          )}
          <span
            data-testid="candle-countdown"
            className="text-[#b774ff] font-semibold"
          >
            Bar {countdownText}
          </span>
          <span
            data-testid="drawing-count"
            className="text-[#8b8988]"
          >
            Drawings: {symbolDrawings.length}
          </span>
          {feedSource && (
            <span className="text-[#8b8988] hidden sm:inline">
              · {feedSource}
            </span>
          )}
        </div>

        {/* Loading / Error overlay when fetching real OHLCV candles */}
        {candles.length === 0 && (isLoading || error) && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#06030b]/85 backdrop-blur-sm px-4 text-center">
            {error ? (
              <>
                <p className="text-xs font-medium text-[#f03b2a] max-w-sm">{error}</p>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="mt-3 rounded-full border border-[#9312ff]/60 bg-[#9312ff]/20 px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#9312ff]"
                  >
                    Retry Real Feed
                  </button>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[#c9c7cc]">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#9312ff] border-t-transparent" />
                <span>Loading real {instrument.displaySymbol} candles...</span>
              </div>
            )}
          </div>
        )}

        {/* Active tool hint banner when a drawing tool is selected */}
        {activeTool !== 'cursor' && activeToolDef && (
          <div className="pointer-events-none absolute left-3 top-8 z-10 rounded-md border border-[#9312ff]/45 bg-[#120820]/90 px-2.5 py-1 text-[11px] text-[#e8d6ff]">
            <span className="font-semibold">{activeToolDef.label}:</span> {activeToolDef.description}
            {draftPoints.length === 1 && ' — click second point to finish'}
          </div>
        )}

        {/* Scale Controls (Bottom-Right Corner inside plot) */}
        <div className="absolute bottom-8 right-[86px] z-10 flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLogScale((v) => !v)}
            className={`rounded px-1.5 py-0.5 text-[10px] font-mono-tabular border transition-colors ${
              logScale
                ? 'border-[#9312ff] bg-[#9312ff]/25 text-white'
                : 'border-white/10 bg-black/60 text-[#8b8988] hover:text-white'
            }`}
            aria-label="Toggle Logarithmic Scale"
          >
            LOG
          </button>
          <button
            type="button"
            onClick={resetChartView}
            className="rounded px-1.5 py-0.5 text-[10px] font-mono-tabular border border-white/10 bg-black/60 text-[#8b8988] hover:text-white transition-colors"
            aria-label="Reset chart zoom and pan"
          >
            AUTO
          </button>
        </div>

        <canvas
          ref={canvasRef}
          data-testid="trading-chart-canvas"
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={() => {
            setHoverPos(null);
            handlePointerUp();
          }}
          onWheel={handleWheel}
          onDoubleClick={resetChartView}
          onContextMenu={handleContextMenu}
          className={`block h-full w-full ${
            activeTool === 'cursor'
              ? isPanning
                ? 'cursor-grabbing'
                : 'cursor-crosshair'
              : 'cursor-cell'
          }`}
        />

        {/* Inline Text Annotation Popover */}
        {textDraft && (
          <form
            onSubmit={handleSubmitTextNote}
            style={{ left: textDraft.x, top: textDraft.y }}
            className="absolute z-30 flex items-center gap-1.5 rounded-xl border border-[#9312ff]/60 bg-[#0f081a]/95 p-2 shadow-2xl backdrop-blur-md"
          >
            <input
              type="text"
              autoFocus
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Chart note..."
              aria-label="Chart text annotation"
              className="w-36 rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-xs text-white focus:border-[#9312ff] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#9312ff] px-2.5 py-1 text-xs font-semibold text-white hover:brightness-110"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setTextDraft(null)}
              className="rounded-lg px-2 py-1 text-xs text-[#8b8988] hover:text-white"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Right-Click Context Menu on Chart */}
        {contextMenu && (
          <div
            role="menu"
            aria-label="Chart Context Menu"
            data-testid="chart-context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="absolute z-40 w-[248px] overflow-hidden rounded-xl border border-[#9312ff]/45 bg-[#0e0718]/98 py-1.5 shadow-[0_14px_44px_rgba(0,0,0,0.75)] backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[11px] font-mono-tabular">
              <span className="text-[#8b8988]">{instrument.displaySymbol}</span>
              <span className="font-semibold text-[#c86dff]">
                @ {formatPrice(contextMenu.price, instrument.decimals)}
              </span>
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onQuickLimitOrder('buy', contextMenu.price);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[#f7f7f8] hover:bg-[#45b558]/15"
            >
              <ArrowUpCircle className="h-3.5 w-3.5 text-[#45b558]" />
              <span>
                Buy Limit @ {formatPrice(contextMenu.price, instrument.decimals)}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onQuickLimitOrder('sell', contextMenu.price);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[#f7f7f8] hover:bg-[#f03b2a]/15"
            >
              <ArrowDownCircle className="h-3.5 w-3.5 text-[#f03b2a]" />
              <span>
                Sell Limit @ {formatPrice(contextMenu.price, instrument.decimals)}
              </span>
            </button>

            <div className="my-1 h-px bg-white/10" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const created: ChartDrawing = {
                  id: `drw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  symbol: instrument.symbol,
                  tool: 'hline',
                  points: [{ timeIndex: contextMenu.timeIndex, price: contextMenu.price }],
                  color: drawColor,
                };
                onChangeDrawings([...drawings, created]);
                setContextMenu(null);
                onNotify(
                  `Horizontal line added @ ${formatPrice(contextMenu.price, instrument.decimals)}`,
                  'violet'
                );
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[#f7f7f8] hover:bg-white/[0.06]"
            >
              <Minus className="h-3.5 w-3.5 text-[#a020ff]" />
              <span>
                Add Horizontal Line @ {formatPrice(contextMenu.price, instrument.decimals)}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onAddAlert(instrument.symbol, contextMenu.price);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[#f7f7f8] hover:bg-white/[0.06]"
            >
              <BellPlus className="h-3.5 w-3.5 text-[#f59e0b]" />
              <span>
                Add Price Alert @ {formatPrice(contextMenu.price, instrument.decimals)}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const str = formatPrice(contextMenu.price, instrument.decimals);
                navigator.clipboard?.writeText(str).catch(() => {});
                onNotify(`Copied price ${str}`, 'violet');
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[#f7f7f8] hover:bg-white/[0.06]"
            >
              <Copy className="h-3.5 w-3.5 text-[#8b8988]" />
              <span>Copy Price</span>
            </button>

            <div className="my-1 h-px bg-white/10" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setLogScale((v) => !v);
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-[#f7f7f8] hover:bg-white/[0.06]"
            >
              <span>Logarithmic Scale</span>
              <span className="font-mono-tabular text-[11px] text-[#b774ff]">
                {logScale ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                resetChartView();
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[#f7f7f8] hover:bg-white/[0.06]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#8b8988]" />
              <span>Reset Chart View</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                clearSymbolDrawings();
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs text-[#f03b2a] hover:bg-[#f03b2a]/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Drawings on {instrument.displaySymbol}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
