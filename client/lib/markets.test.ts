import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MARKET_INSTRUMENTS,
  parseBinanceKlines,
  parseYahooChartCandles,
  applyLiveTickToCandles,
  getCandleCountdown,
  computeHeikinAshi,
} from './markets';
import { calcSMA, calcEMA, calcBollingerBands, calcRSI, calcMACD } from './indicators';

test('catalog contains NIFTY 50 and exactly 50 unique crypto instruments', () => {
  const nifty = MARKET_INSTRUMENTS.filter((m) => m.symbol === 'NIFTY50');
  const cryptos = MARKET_INSTRUMENTS.filter((m) => m.category === 'crypto');
  const uniqueSymbols = new Set(MARKET_INSTRUMENTS.map((m) => m.symbol));

  assert.equal(nifty.length, 1, 'NIFTY50 must exist');
  assert.equal(cryptos.length, 50, 'Must include 50 distinct crypto markets');
  assert.equal(uniqueSymbols.size, MARKET_INSTRUMENTS.length, 'All symbols must be unique');
});

test('parseBinanceKlines parses real Binance kline arrays and validates OHLCV invariants', () => {
  const raw = [
    [1733300040000, '96100.50', '96240.00', '96010.25', '96180.75', '12.45'],
    [1733300100000, '96180.75', '96300.00', '96150.00', '96275.00', '18.20'],
    [1733300160000, '0', '0', '0', '0', '0'], // invalid zero bar filtered out
  ];
  const parsed = parseBinanceKlines(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].time, 1733300040);
  assert.equal(parsed[0].open, 96100.5);
  assert.equal(parsed[1].close, 96275);
  assert.ok(parsed[0].high >= Math.max(parsed[0].open, parsed[0].close));
  assert.ok(parsed[0].low <= Math.min(parsed[0].open, parsed[0].close));
});

test('parseYahooChartCandles parses NSE NIFTY 50 data, skips nulls, and aggregates 4H buckets', () => {
  const timestamps = [1733299200, 1733302800, 1733306400, 1733313600]; // first 3 in same 4h bucket, 4th in next
  const quote = {
    open: [24500, 24540, null, 24610],
    high: [24560, 24620, null, 24690],
    low: [24480, 24510, null, 24590],
    close: [24540, 24600, null, 24675],
    volume: [1000, 1200, null, 900],
  };

  const hourly = parseYahooChartCandles(timestamps, quote, 1);
  assert.equal(hourly.length, 3);
  assert.equal(hourly[1].close, 24600);

  const fourHour = parseYahooChartCandles(timestamps, quote, 4);
  assert.equal(fourHour.length, 2);
  assert.equal(fourHour[0].open, 24500);
  assert.equal(fourHour[0].high, 24620);
  assert.equal(fourHour[0].low, 24480);
  assert.equal(fourHour[0].close, 24600);
  assert.equal(fourHour[0].volume, 2200);
});

test('live tick updates current bar and rolls over on new timeframe bucket', () => {
  const baseCandles = [
    { time: 1733300040, open: 96000, high: 96100, low: 95900, close: 96050, volume: 100 },
  ];

  const sameBucket = applyLiveTickToCandles(baseCandles, 96250.5, 60, 1733300065, 2, 12);
  assert.equal(sameBucket.length, 1);
  assert.equal(sameBucket[0].close, 96250.5);
  assert.equal(sameBucket[0].high, 96250.5);

  const rolled = applyLiveTickToCandles(sameBucket, 96180.25, 60, 1733300105, 2, 8);
  assert.equal(rolled.length, 2);
  assert.equal(rolled[1].time, 1733300100);
  assert.equal(rolled[1].open, 96250.5);
  assert.equal(rolled[1].close, 96180.25);
});

test('candle countdown timer formats remaining time accurately', () => {
  const bucketStartSec = 1733300040; // exact multiple of 60
  const res1m = getCandleCountdown(60, (bucketStartSec + 18) * 1000);
  assert.equal(res1m.remainingSec, 42);
  assert.equal(res1m.formatted, '00:42');
});

test('technical indicators and Heikin Ashi compute valid numeric series', () => {
  const candles = Array.from({ length: 80 }, (_, i) => {
    const close = 50000 + Math.sin(i * 0.25) * 400 + i * 15;
    return {
      time: 1733300040 + i * 60,
      open: close - 20,
      high: close + 65,
      low: close - 55,
      close,
      volume: 120 + i * 5,
    };
  });
  const sma20 = calcSMA(candles, 20);
  const ema50 = calcEMA(candles, 50);
  const bb = calcBollingerBands(candles, 20, 2);
  const rsi = calcRSI(candles, 14);
  const macd = calcMACD(candles, 12, 26, 9);
  const ha = computeHeikinAshi(candles);

  assert.equal(sma20[18], null);
  assert.ok(typeof sma20[19] === 'number' && Number.isFinite(sma20[19]));
  assert.ok(typeof ema50[79] === 'number' && Number.isFinite(ema50[79]));
  assert.ok((bb.upper[79] as number) >= (bb.middle[79] as number));
  assert.ok((bb.lower[79] as number) <= (bb.middle[79] as number));
  assert.ok((rsi[79] as number) >= 0 && (rsi[79] as number) <= 100);
  assert.ok(typeof macd.histogram[79] === 'number');
  assert.equal(ha.length, candles.length);
});
