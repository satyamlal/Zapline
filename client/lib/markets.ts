export type MarketCategory = 'index' | 'crypto';

export type TimeframeKey = '1s' | '1m' | '5m' | '15m' | '1H' | '4H' | '1D' | '1W';

export const TIMEFRAMES: {
  key: TimeframeKey;
  label: string;
  seconds: number;
  binanceInterval: string;
  yahooInterval: string;
  yahooRange: string;
}[] = [
  { key: '1s', label: '1s', seconds: 1, binanceInterval: '1s', yahooInterval: '1m', yahooRange: '1d' },
  { key: '1m', label: '1m', seconds: 60, binanceInterval: '1m', yahooInterval: '1m', yahooRange: '1d' },
  { key: '5m', label: '5m', seconds: 300, binanceInterval: '5m', yahooInterval: '5m', yahooRange: '5d' },
  { key: '15m', label: '15m', seconds: 900, binanceInterval: '15m', yahooInterval: '15m', yahooRange: '5d' },
  { key: '1H', label: '1H', seconds: 3600, binanceInterval: '1h', yahooInterval: '1h', yahooRange: '1mo' },
  { key: '4H', label: '4H', seconds: 14400, binanceInterval: '4h', yahooInterval: '1h', yahooRange: '3mo' },
  { key: '1D', label: '1D', seconds: 86400, binanceInterval: '1d', yahooInterval: '1d', yahooRange: '1y' },
  { key: '1W', label: '1W', seconds: 604800, binanceInterval: '1w', yahooInterval: '1wk', yahooRange: '5y' },
];

export interface MarketInstrument {
  symbol: string;
  displaySymbol: string;
  name: string;
  category: MarketCategory;
  sector: string;
  decimals: number;
  currencyUnit: string;
}

export interface Candle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface OrderBookSnapshot {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  spread: number;
  spreadPct: number;
  source: string;
  note?: string;
}

export interface RecentTrade {
  id: string;
  price: number;
  size: number;
  side: 'buy' | 'sell';
  time: string;
  timestamp: number;
}

export interface MarketTick {
  symbol: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  bidPrice?: number;
  askPrice?: number;
  lastTickDir: 'up' | 'down' | 'flat';
  source: string;
  updatedAt: number;
}

// 1 Live Equity Index (NSE NIFTY 50) + 50 Actively Trading Live Crypto Pairs (Binance Spot)
export const MARKET_INSTRUMENTS: MarketInstrument[] = [
  {
    symbol: 'NIFTY50',
    displaySymbol: 'NIFTY 50',
    name: 'NSE NIFTY 50 Index',
    category: 'index',
    sector: 'Equity Index',
    decimals: 2,
    currencyUnit: 'INR',
  },
  // 50 Live Actively Traded Crypto Pairs on Binance Spot
  { symbol: 'BTCUSDT', displaySymbol: 'BTC/USDT', name: 'Bitcoin', category: 'crypto', sector: 'Layer 1', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'ETHUSDT', displaySymbol: 'ETH/USDT', name: 'Ethereum', category: 'crypto', sector: 'Layer 1', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'SOLUSDT', displaySymbol: 'SOL/USDT', name: 'Solana', category: 'crypto', sector: 'Layer 1', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'BNBUSDT', displaySymbol: 'BNB/USDT', name: 'BNB Chain', category: 'crypto', sector: 'Layer 1', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'XRPUSDT', displaySymbol: 'XRP/USDT', name: 'XRP Ledger', category: 'crypto', sector: 'Payments', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'ADAUSDT', displaySymbol: 'ADA/USDT', name: 'Cardano', category: 'crypto', sector: 'Layer 1', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'DOGEUSDT', displaySymbol: 'DOGE/USDT', name: 'Dogecoin', category: 'crypto', sector: 'Meme', decimals: 5, currencyUnit: 'USDT' },
  { symbol: 'AVAXUSDT', displaySymbol: 'AVAX/USDT', name: 'Avalanche', category: 'crypto', sector: 'Layer 1', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'DOTUSDT', displaySymbol: 'DOT/USDT', name: 'Polkadot', category: 'crypto', sector: 'Layer 0', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'LINKUSDT', displaySymbol: 'LINK/USDT', name: 'Chainlink', category: 'crypto', sector: 'Oracle', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'POLUSDT', displaySymbol: 'POL/USDT', name: 'Polygon', category: 'crypto', sector: 'Layer 2', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'LTCUSDT', displaySymbol: 'LTC/USDT', name: 'Litecoin', category: 'crypto', sector: 'Payments', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'BCHUSDT', displaySymbol: 'BCH/USDT', name: 'Bitcoin Cash', category: 'crypto', sector: 'Payments', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'ATOMUSDT', displaySymbol: 'ATOM/USDT', name: 'Cosmos', category: 'crypto', sector: 'Layer 0', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'UNIUSDT', displaySymbol: 'UNI/USDT', name: 'Uniswap', category: 'crypto', sector: 'DeFi', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'XLMUSDT', displaySymbol: 'XLM/USDT', name: 'Stellar', category: 'crypto', sector: 'Payments', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'ETCUSDT', displaySymbol: 'ETC/USDT', name: 'Ethereum Classic', category: 'crypto', sector: 'Layer 1', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'FILUSDT', displaySymbol: 'FIL/USDT', name: 'Filecoin', category: 'crypto', sector: 'Storage', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'APTUSDT', displaySymbol: 'APT/USDT', name: 'Aptos', category: 'crypto', sector: 'Layer 1', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'ARBUSDT', displaySymbol: 'ARB/USDT', name: 'Arbitrum', category: 'crypto', sector: 'Layer 2', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'OPUSDT', displaySymbol: 'OP/USDT', name: 'Optimism', category: 'crypto', sector: 'Layer 2', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'NEARUSDT', displaySymbol: 'NEAR/USDT', name: 'NEAR Protocol', category: 'crypto', sector: 'Layer 1', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'INJUSDT', displaySymbol: 'INJ/USDT', name: 'Injective', category: 'crypto', sector: 'DeFi', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'SUIUSDT', displaySymbol: 'SUI/USDT', name: 'Sui Network', category: 'crypto', sector: 'Layer 1', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'SEIUSDT', displaySymbol: 'SEI/USDT', name: 'Sei Network', category: 'crypto', sector: 'Layer 1', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'TIAUSDT', displaySymbol: 'TIA/USDT', name: 'Celestia', category: 'crypto', sector: 'Modular', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'RUNEUSDT', displaySymbol: 'RUNE/USDT', name: 'THORChain', category: 'crypto', sector: 'DeFi', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'AAVEUSDT', displaySymbol: 'AAVE/USDT', name: 'Aave', category: 'crypto', sector: 'DeFi', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'MKRUSDT', displaySymbol: 'MKR/USDT', name: 'Maker', category: 'crypto', sector: 'DeFi', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'SNXUSDT', displaySymbol: 'SNX/USDT', name: 'Synthetix', category: 'crypto', sector: 'DeFi', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'CRVUSDT', displaySymbol: 'CRV/USDT', name: 'Curve DAO', category: 'crypto', sector: 'DeFi', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'LDOUSDT', displaySymbol: 'LDO/USDT', name: 'Lido DAO', category: 'crypto', sector: 'Staking', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'GRTUSDT', displaySymbol: 'GRT/USDT', name: 'The Graph', category: 'crypto', sector: 'AI & Data', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'IMXUSDT', displaySymbol: 'IMX/USDT', name: 'Immutable', category: 'crypto', sector: 'Gaming', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'RENDERUSDT', displaySymbol: 'RENDER/USDT', name: 'Render Network', category: 'crypto', sector: 'AI & Compute', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'FETUSDT', displaySymbol: 'FET/USDT', name: 'ASI Alliance', category: 'crypto', sector: 'AI & Compute', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'WIFUSDT', displaySymbol: 'WIF/USDT', name: 'dogwifhat', category: 'crypto', sector: 'Meme', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'PEPEUSDT', displaySymbol: 'PEPE/USDT', name: 'Pepe', category: 'crypto', sector: 'Meme', decimals: 8, currencyUnit: 'USDT' },
  { symbol: 'SHIBUSDT', displaySymbol: 'SHIB/USDT', name: 'Shiba Inu', category: 'crypto', sector: 'Meme', decimals: 8, currencyUnit: 'USDT' },
  { symbol: 'BONKUSDT', displaySymbol: 'BONK/USDT', name: 'Bonk', category: 'crypto', sector: 'Meme', decimals: 8, currencyUnit: 'USDT' },
  { symbol: 'ALGOUSDT', displaySymbol: 'ALGO/USDT', name: 'Algorand', category: 'crypto', sector: 'Layer 1', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'VETUSDT', displaySymbol: 'VET/USDT', name: 'VeChain', category: 'crypto', sector: 'Enterprise', decimals: 5, currencyUnit: 'USDT' },
  { symbol: 'HBARUSDT', displaySymbol: 'HBAR/USDT', name: 'Hedera', category: 'crypto', sector: 'Enterprise', decimals: 5, currencyUnit: 'USDT' },
  { symbol: 'ICPUSDT', displaySymbol: 'ICP/USDT', name: 'Internet Computer', category: 'crypto', sector: 'Layer 1', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'STXUSDT', displaySymbol: 'STX/USDT', name: 'Stacks', category: 'crypto', sector: 'Bitcoin L2', decimals: 3, currencyUnit: 'USDT' },
  { symbol: 'QNTUSDT', displaySymbol: 'QNT/USDT', name: 'Quant', category: 'crypto', sector: 'Interop', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'EGLDUSDT', displaySymbol: 'EGLD/USDT', name: 'MultiversX', category: 'crypto', sector: 'Layer 1', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'KAVAUSDT', displaySymbol: 'KAVA/USDT', name: 'Kava', category: 'crypto', sector: 'DeFi', decimals: 4, currencyUnit: 'USDT' },
  { symbol: 'ZECUSDT', displaySymbol: 'ZEC/USDT', name: 'Zcash', category: 'crypto', sector: 'Privacy', decimals: 2, currencyUnit: 'USDT' },
  { symbol: 'TRXUSDT', displaySymbol: 'TRX/USDT', name: 'TRON', category: 'crypto', sector: 'Layer 1', decimals: 4, currencyUnit: 'USDT' },
];

export const CRYPTO_SYMBOLS: string[] = MARKET_INSTRUMENTS.filter(
  (m) => m.category === 'crypto'
).map((m) => m.symbol);

export const INSTRUMENT_MAP: Record<string, MarketInstrument> = Object.fromEntries(
  MARKET_INSTRUMENTS.map((item) => [item.symbol, item])
);

export function roundPrice(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function formatPrice(value: number, decimals = 2): string {
  if (!Number.isFinite(value) || value === 0) return '—';
  if (decimals >= 6) {
    return value.toFixed(decimals);
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toFixed(2);
}

export function getTimeframeMeta(tf: TimeframeKey) {
  return TIMEFRAMES.find((t) => t.key === tf) ?? TIMEFRAMES[1];
}

export function getTimeframeSeconds(tf: TimeframeKey): number {
  return getTimeframeMeta(tf).seconds;
}

/**
 * Parse raw Binance /api/v3/klines rows into validated Candle[]
 */
export function parseBinanceKlines(rows: unknown[]): Candle[] {
  const out: Candle[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const time = Math.floor(Number(row[0]) / 1000);
    const open = Number(row[1]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    const volume = Number(row[5]);
    if (
      !Number.isFinite(time) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      open <= 0 ||
      close <= 0
    ) {
      continue;
    }
    out.push({
      time,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume: Number.isFinite(volume) && volume >= 0 ? volume : 0,
    });
  }
  return out;
}

/**
 * Parse Yahoo Finance /v8/finance/chart JSON into validated Candle[]
 * Optionally aggregates hourly bars into 4H candles when requested.
 */
export function parseYahooChartCandles(
  timestamps: number[] | undefined,
  quote:
    | {
        open?: (number | null)[];
        high?: (number | null)[];
        low?: (number | null)[];
        close?: (number | null)[];
        volume?: (number | null)[];
      }
    | undefined,
  aggregateHours = 1
): Candle[] {
  if (!Array.isArray(timestamps) || !quote) return [];
  const raw: Candle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i];
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i] ?? 0;
    if (
      typeof t !== 'number' ||
      typeof o !== 'number' ||
      typeof h !== 'number' ||
      typeof l !== 'number' ||
      typeof c !== 'number' ||
      !Number.isFinite(o) ||
      !Number.isFinite(c) ||
      o <= 0 ||
      c <= 0
    ) {
      continue;
    }
    raw.push({
      time: t,
      open: o,
      high: Math.max(h, o, c),
      low: Math.min(l, o, c),
      close: c,
      volume: typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0,
    });
  }

  if (aggregateHours <= 1 || raw.length === 0) return raw;

  const bucketSec = aggregateHours * 3600;
  const aggregated: Candle[] = [];
  for (const bar of raw) {
    const bucket = Math.floor(bar.time / bucketSec) * bucketSec;
    const prev = aggregated[aggregated.length - 1];
    if (!prev || prev.time !== bucket) {
      aggregated.push({ ...bar, time: bucket });
    } else {
      prev.high = Math.max(prev.high, bar.high);
      prev.low = Math.min(prev.low, bar.low);
      prev.close = bar.close;
      prev.volume += bar.volume;
    }
  }
  return aggregated;
}

/**
 * Update the forming candle with a real live exchange price tick, rolling over on timeframe boundary.
 */
export function applyLiveTickToCandles(
  candles: Candle[],
  nextPrice: number,
  timeframeSec: number,
  nowSec: number,
  decimals: number,
  tickVolume = 0
): Candle[] {
  if (!Number.isFinite(nextPrice) || nextPrice <= 0) return candles;
  const p = roundPrice(nextPrice, decimals);
  const bucket = Math.floor(nowSec / timeframeSec) * timeframeSec;

  if (candles.length === 0) {
    return [{ time: bucket, open: p, high: p, low: p, close: p, volume: Math.max(0, tickVolume) }];
  }

  const last = candles[candles.length - 1];
  if (bucket > last.time) {
    const newBar: Candle = {
      time: bucket,
      open: last.close,
      high: Math.max(last.close, p),
      low: Math.min(last.close, p),
      close: p,
      volume: Math.max(0, tickVolume),
    };
    const next = [...candles, newBar];
    return next.length > 320 ? next.slice(next.length - 320) : next;
  }

  const updated: Candle = {
    ...last,
    high: Math.max(last.high, p),
    low: Math.min(last.low, p),
    close: p,
    volume: last.volume + Math.max(0, tickVolume),
  };
  const copy = candles.slice();
  copy[copy.length - 1] = updated;
  return copy;
}

export function getCandleCountdown(timeframeSec: number, nowMs: number): {
  remainingSec: number;
  formatted: string;
} {
  const nowSec = Math.floor(nowMs / 1000);
  const elapsed = nowSec % timeframeSec;
  const remainingSec = Math.max(0, timeframeSec - elapsed);

  const hrs = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  const formatted =
    hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;

  return { remainingSec, formatted };
}

export function computeHeikinAshi(candles: Candle[]): Candle[] {
  if (candles.length === 0) return [];
  const result: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen =
      i === 0 ? (c.open + c.close) / 2 : (result[i - 1].open + result[i - 1].close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    result.push({
      time: c.time,
      open: haOpen,
      high: haHigh,
      low: haLow,
      close: haClose,
      volume: c.volume,
    });
  }
  return result;
}
