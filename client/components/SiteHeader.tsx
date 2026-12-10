'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Zap, Menu, X } from 'lucide-react';
import { useTrading } from './TradingProvider';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/trade', label: 'Terminal' },
  { href: '/markets', label: 'Markets' },
  { href: '/portfolio', label: 'Portfolio' },
  { href: '/features', label: 'Features' },
  { href: '/referral', label: 'Referral' },
  { href: '/faq', label: 'FAQ' },
];

export function SiteHeader({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  const { metrics } = useTrading();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header
      className={`sticky top-0 z-50 w-full border-b border-white/10 bg-[#05030a]/90 backdrop-blur-md ${
        compact ? 'h-12' : 'h-16'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-6 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-[#f7f7f8] whitespace-nowrap shrink-0"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#a020ff] to-[#7a1cf8] shadow-[0_0_18px_rgba(147,18,255,0.55)]">
            <Zap className="h-4 w-4 text-white fill-white" />
          </span>
          <span>Zapline</span>
        </Link>

        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-1.5 py-1"
        >
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1a1324] text-[#f7f7f8] border border-white/10'
                    : 'text-[#8b8988] hover:text-[#f7f7f8]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/portfolio"
            className="hidden sm:flex items-center gap-2 rounded-full border border-[#9312ff]/35 bg-[#9312ff]/10 px-3 py-1.5 text-xs font-mono-tabular text-[#f7f7f8] hover:border-[#9312ff] transition-colors whitespace-nowrap shrink-0"
            title="Virtual ZAP Equity"
          >
            <span className="text-[#8b8988] font-sans">Equity</span>
            <span className="font-semibold text-white">
              {metrics.equity.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              ZAP
            </span>
          </Link>

          <Link
            href="/trade"
            className="rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(147,18,255,0.45)] hover:brightness-110 hover:shadow-[0_0_28px_rgba(160,32,255,0.75)] transition-all whitespace-nowrap shrink-0"
          >
            Trade Live
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-[#f7f7f8]"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden border-b border-white/10 bg-[#080410]/95 backdrop-blur-xl px-4 py-3 flex flex-col gap-1"
        >
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  active ? 'bg-[#9312ff]/20 text-white' : 'text-[#8b8988] hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
