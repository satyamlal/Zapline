'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Copy, Check, Users, Sparkles, ArrowRight } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { useTrading } from '@/components/TradingProvider';

const TIERS = [
  { tier: 'Tier 1 · Spark', volumeReq: '0 – 250K ZAP', rebate: '15%', bonus: '2,500 ZAP' },
  { tier: 'Tier 2 · Surge', volumeReq: '250K – 1M ZAP', rebate: '22%', bonus: '10,000 ZAP' },
  { tier: 'Tier 3 · Royal Violet', volumeReq: '1M+ ZAP', rebate: '30%', bonus: '35,000 ZAP' },
];

export default function ReferralPage() {
  const { pushToast } = useTrading();
  const [copied, setCopied] = useState(false);
  const [invitedTraders, setInvitedTraders] = useState(12);
  const [avgVolume, setAvgVolume] = useState(85000);

  const referralUrl = 'https://zapline.app/r/alext-0x3f49c7e';
  const estMonthlyZap = Math.round(invitedTraders * avgVolume * 0.0005 * 0.25);

  const handleCopy = () => {
    navigator.clipboard?.writeText(referralUrl).catch(() => {});
    setCopied(true);
    pushToast('Referral link copied to clipboard', 'violet');
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="min-h-screen bg-black text-[#f7f7f8]">
      <SiteHeader />

      <main className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 space-y-10">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-display text-4xl font-bold tracking-tight text-white">
            Zapline Referral Program
          </h1>
          <p className="text-sm text-[#9c99a1] leading-relaxed">
            Invite fellow chartists and paper-traders to Zapline. Earn recurring virtual ZAP fee
            rebates whenever your network trades NIFTY 50 or any of the 50 live crypto pairs.
          </p>
        </div>

        {/* Referral Link Box + Interactive Estimator */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#9312ff]/40 bg-[#0b0614] p-6 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-[#a020ff]" />
                <span>Your Personal Referral Link</span>
              </div>
              <p className="mt-1 text-xs text-[#8b8988]">
                Active profile: Alex T. (0x3f4…9c7e) · Current rebate rate: 25%
              </p>

              <div className="mt-4 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={referralUrl}
                  aria-label="Personal referral link"
                  className="flex-1 rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 font-mono-tabular text-xs text-[#f7f7f8]"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110 whitespace-nowrap"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-5 font-mono-tabular">
              <div>
                <div className="font-sans text-[11px] text-[#8b8988]">Active Referrals</div>
                <div className="mt-1 text-xl font-bold text-white">28</div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-[#8b8988]">Total Earned</div>
                <div className="mt-1 text-xl font-bold text-[#45b558]">14,820 ZAP</div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-[#8b8988]">Tier Status</div>
                <div className="mt-1 text-xl font-bold text-[#b774ff]">Surge</div>
              </div>
            </div>
          </div>

          {/* Interactive Reward Calculator */}
          <div className="rounded-2xl border border-white/10 bg-[#090512] p-6 space-y-5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles className="h-4 w-4 text-[#a020ff]" />
              <span>Monthly Rebate Estimator</span>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="ref-traders" className="text-[#8b8988]">
                  Invited Active Traders
                </label>
                <span className="font-mono-tabular font-semibold text-white">
                  {invitedTraders} traders
                </span>
              </div>
              <input
                id="ref-traders"
                type="range"
                min={1}
                max={100}
                value={invitedTraders}
                onChange={(e) => setInvitedTraders(Number(e.target.value))}
                className="w-full accent-[#9312ff]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="ref-volume" className="text-[#8b8988]">
                  Avg. Monthly Volume per Trader
                </label>
                <span className="font-mono-tabular font-semibold text-white">
                  {avgVolume.toLocaleString()} ZAP
                </span>
              </div>
              <input
                id="ref-volume"
                type="range"
                min={10000}
                max={500000}
                step={5000}
                value={avgVolume}
                onChange={(e) => setAvgVolume(Number(e.target.value))}
                className="w-full accent-[#9312ff]"
              />
            </div>

            <div className="rounded-xl border border-[#9312ff]/35 bg-[#120820] p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-[#8b8988]">Estimated Monthly Rebate</div>
                <div className="mt-1 font-display text-2xl font-bold text-[#45b558] font-mono-tabular">
                  +{estMonthlyZap.toLocaleString()} ZAP
                </div>
              </div>
              <Link
                href="/trade"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#c86dff] hover:text-white"
              >
                Start Trading <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* Tier Breakdown */}
        <section className="rounded-2xl border border-white/10 bg-[#08040f] overflow-hidden">
          <div className="border-b border-white/10 px-6 py-4">
            <h2 className="font-display text-lg font-bold text-white">Rebate Tiers</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-white/10 text-xs text-[#8b8988]">
                <tr>
                  <th className="px-6 py-3 font-medium">Tier</th>
                  <th className="px-6 py-3 font-medium">30-Day Network Volume</th>
                  <th className="px-6 py-3 font-medium">Fee Rebate</th>
                  <th className="px-6 py-3 font-medium">Milestone Bonus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-mono-tabular">
                {TIERS.map((t) => (
                  <tr key={t.tier} className="hover:bg-white/[0.02]">
                    <td className="px-6 py-3.5 font-sans font-semibold text-white">{t.tier}</td>
                    <td className="px-6 py-3.5 text-[#c9c7cc]">{t.volumeReq}</td>
                    <td className="px-6 py-3.5 font-semibold text-[#45b558]">{t.rebate}</td>
                    <td className="px-6 py-3.5 text-[#b774ff]">{t.bonus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
