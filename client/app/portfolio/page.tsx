'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Wallet, PlusCircle, RotateCcw, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { useTrading } from '@/components/TradingProvider';
import { INSTRUMENT_MAP, formatPrice } from '@/lib/markets';
import { calcPositionUnrealizedPnl } from '@/lib/trading';

export default function PortfolioPage() {
  const {
    ticks,
    trading,
    metrics,
    closePosition,
    topUpBalance,
    resetAccount,
    toggleWalletConnection,
  } = useTrading();

  const [depositInput, setDepositInput] = useState('25000');
  const [depositError, setDepositError] = useState<string | null>(null);

  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    setDepositError(null);
    const amount = parseFloat(depositInput);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
      setDepositError('Enter an amount between 1 and 10,000,000 virtual ZAP.');
      return;
    }
    topUpBalance(amount);
  };

  // Build honest equity curve strictly from initial 100k + real closed trades + live equity
  const curvePoints = (() => {
    const pts: number[] = [100000];
    let running = 100000;
    const closed = [...trading.tradeHistory]
      .filter((t) => t.action === 'close')
      .reverse();
    for (const trd of closed) {
      running += trd.realizedPnl;
      pts.push(running);
    }
    pts.push(metrics.equity);
    return pts;
  })();

  const minEq = Math.min(...curvePoints) * 0.996;
  const maxEq = Math.max(...curvePoints) * 1.004;
  const span = Math.max(1, maxEq - minEq);
  const svgW = 680;
  const svgH = 180;
  const linePath = curvePoints
    .map((v, i) => {
      const x = (i / (curvePoints.length - 1)) * svgW;
      const y = svgH - ((v - minEq) / span) * (svgH - 24) - 12;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  const areaPath = `${linePath} L ${svgW} ${svgH} L 0 ${svgH} Z`;

  return (
    <div className="min-h-screen bg-black text-[#f7f7f8]">
      <SiteHeader />

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 py-8 space-y-8">
        {/* Header & Wallet Status */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Portfolio & Virtual ZAP Wallet
            </h1>
            <p className="mt-1.5 text-sm text-[#8b8988]">
              Paper-trade NIFTY 50 and 50 live crypto markets risk-free with virtual ZAP currency.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={toggleWalletConnection}
              className="flex items-center gap-2 rounded-full border border-white/15 bg-[#0e0718] px-4 py-2 text-xs font-medium text-[#f7f7f8] hover:border-[#9312ff]"
            >
              <ShieldCheck
                className={`h-4 w-4 ${trading.walletConnected ? 'text-[#45b558]' : 'text-[#8b8988]'}`}
              />
              <span>
                Alex T. ·{' '}
                <span className="font-mono-tabular text-[#8b8988]">
                  {trading.walletConnected ? trading.walletAddress : 'Disconnected'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={resetAccount}
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#c9c7cc] hover:border-[#f03b2a] hover:text-[#f03b2a]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset to 100,000 ZAP</span>
            </button>
          </div>
        </div>

        {/* 4-Column KPI Summary Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[#9312ff]/35 bg-[#0b0614] p-5">
            <div className="text-xs text-[#8b8988]">Total Account Equity</div>
            <div className="mt-2 font-display text-2xl font-bold text-white font-mono-tabular">
              {metrics.equity.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              <span className="text-sm font-sans text-[#b774ff]">ZAP</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0b0614] p-5">
            <div className="text-xs text-[#8b8988]">Available Cash Balance</div>
            <div className="mt-2 font-display text-2xl font-bold text-white font-mono-tabular">
              {metrics.availableBalance.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              <span className="text-sm font-sans text-[#8b8988]">ZAP</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0b0614] p-5">
            <div className="text-xs text-[#8b8988]">Live Unrealized P&L</div>
            <div
              className={`mt-2 font-display text-2xl font-bold font-mono-tabular ${
                metrics.unrealizedPnl >= 0 ? 'text-[#45b558]' : 'text-[#f03b2a]'
              }`}
            >
              {metrics.unrealizedPnl >= 0 ? '+' : ''}
              {metrics.unrealizedPnl.toFixed(2)} ZAP
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0b0614] p-5">
            <div className="text-xs text-[#8b8988]">Realized P&L / Win Rate</div>
            <div className="mt-2 flex items-baseline justify-between font-mono-tabular">
              <span
                className={`font-display text-2xl font-bold ${
                  metrics.realizedPnl >= 0 ? 'text-[#45b558]' : 'text-[#f03b2a]'
                }`}
              >
                {metrics.realizedPnl >= 0 ? '+' : ''}
                {metrics.realizedPnl.toFixed(2)}
              </span>
              <span className="text-xs text-[#b774ff] font-semibold">
                {metrics.winRate.toFixed(1)}% ({metrics.closedTrades} closed)
              </span>
            </div>
          </div>
        </section>

        {/* Equity Curve + Virtual ZAP Top-up Form */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-6">
          <div className="rounded-2xl border border-white/10 bg-[#08040f] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Virtual ZAP Equity Curve
                </h2>
                <p className="text-xs text-[#8b8988]">
                  Live mark-to-market performance across NIFTY 50 & crypto positions
                </p>
              </div>
              <Link
                href="/trade"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#b774ff] hover:text-white"
              >
                Open Terminal <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="h-[190px] w-full">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-full w-full">
                <defs>
                  <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9312ff" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#9312ff" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path d={areaPath} fill="url(#eqGrad)" />
                <path d={linePath} fill="none" stroke="#a020ff" strokeWidth={2.5} />
              </svg>
            </div>
          </div>

          <form
            onSubmit={handleDeposit}
            className="rounded-2xl border border-[#9312ff]/35 bg-[#0b0614] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Wallet className="h-4 w-4 text-[#a020ff]" />
                <span>Mint Virtual ZAP Funds</span>
              </div>
              <p className="mt-1 text-xs text-[#8b8988]">
                Add simulated paper-trading funds to test multi-leg strategies on NIFTY 50 or any of
                the 50 live crypto pairs.
              </p>

              <div className="mt-4">
                <label htmlFor="zap-deposit-amount" className="mb-1.5 block text-xs text-[#8b8988]">
                  Amount (ZAP)
                </label>
                <input
                  id="zap-deposit-amount"
                  type="number"
                  step="any"
                  value={depositInput}
                  onChange={(e) => {
                    setDepositInput(e.target.value);
                    setDepositError(null);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 font-mono-tabular text-sm text-white focus:border-[#9312ff] focus:outline-none"
                />
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[10000, 25000, 100000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepositInput(String(amt))}
                      className="rounded-lg border border-white/10 bg-white/[0.03] py-1.5 font-mono-tabular text-xs text-[#c9c7cc] hover:border-[#9312ff] hover:text-white"
                    >
                      +{amt.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              {depositError && (
                <div role="alert" className="mt-3 text-xs text-[#f03b2a]">
                  {depositError}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(147,18,255,0.45)] hover:brightness-110 transition-all"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Add Virtual ZAP Balance</span>
            </button>
          </form>
        </section>

        {/* Open Positions Table */}
        <section className="rounded-2xl border border-white/10 bg-[#08040f] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <h2 className="font-display text-base font-bold text-white">
              Open Positions ({trading.positions.length})
            </h2>
            <Link
              href="/trade"
              className="text-xs font-medium text-[#b774ff] hover:text-white"
            >
              Manage in Terminal →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[11px] text-[#8b8988]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Market</th>
                  <th className="px-5 py-2.5 font-medium">Side</th>
                  <th className="px-5 py-2.5 font-medium text-right">Quantity</th>
                  <th className="px-5 py-2.5 font-medium text-right">Entry Price</th>
                  <th className="px-5 py-2.5 font-medium text-right">Live Price</th>
                  <th className="px-5 py-2.5 font-medium text-right">Unrealized P&L</th>
                  <th className="px-5 py-2.5 font-medium text-right">Close</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-mono-tabular">
                {trading.positions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center font-sans text-[#8b8988]">
                      No active positions. Visit the{' '}
                      <Link href="/trade" className="text-[#b774ff] underline">
                        Trading Terminal
                      </Link>{' '}
                      to open a trade.
                    </td>
                  </tr>
                ) : (
                  trading.positions.map((pos) => {
                    const inst = INSTRUMENT_MAP[pos.symbol];
                    const mark = ticks[pos.symbol]?.price ?? pos.entryPrice;
                    const pnl = calcPositionUnrealizedPnl(pos, mark);
                    return (
                      <tr key={pos.id} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3 font-sans font-semibold text-white">
                          <Link href={`/trade?symbol=${pos.symbol}`} className="hover:text-[#b774ff]">
                            {inst?.displaySymbol ?? pos.symbol}
                          </Link>
                        </td>
                        <td
                          className={`px-5 py-3 font-semibold ${
                            pos.side === 'buy' ? 'text-[#45b558]' : 'text-[#f03b2a]'
                          }`}
                        >
                          {pos.side === 'buy' ? 'LONG' : 'SHORT'} {pos.leverage}x
                        </td>
                        <td className="px-5 py-3 text-right">{pos.quantity}</td>
                        <td className="px-5 py-3 text-right">
                          {formatPrice(pos.entryPrice, inst?.decimals ?? 2)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {formatPrice(mark, inst?.decimals ?? 2)}
                        </td>
                        <td
                          className={`px-5 py-3 text-right font-semibold ${
                            pnl >= 0 ? 'text-[#45b558]' : 'text-[#f03b2a]'
                          }`}
                        >
                          {pnl >= 0 ? '+' : ''}
                          {pnl.toFixed(2)} ZAP
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => closePosition(pos.id)}
                            className="rounded-lg border border-[#f03b2a]/40 bg-[#f03b2a]/10 px-3 py-1 font-sans text-xs font-medium text-[#f03b2a] hover:bg-[#f03b2a] hover:text-white transition-colors"
                          >
                            Close Position
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
