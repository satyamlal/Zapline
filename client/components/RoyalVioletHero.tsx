'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Zap, Menu, X } from 'lucide-react';
import { RoyalVioletSky } from './RoyalVioletSky';
import { HeroDashboardPreview } from './HeroDashboardPreview';
import { LandingSections } from './LandingSections';

const STAGE_W = 1672;
const STAGE_H = 941;

const HERO_MENU = [
  { label: 'Home', href: '#home', active: true },
  { label: 'Features', href: '#features', active: false },
  { label: 'Zapline Advantage', href: '#advantage', active: false },
  { label: 'Referral', href: '#community', active: false },
  { label: 'FAQ', href: '/faq', active: false },
];

export function RoyalVioletHero() {
  const [viewport, setViewport] = useState({ w: 1440, h: 960 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setReducedMotion(mq.matches);
    };
    const rafId = window.requestAnimationFrame(update);
    window.addEventListener('resize', update);

    const onMqChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onMqChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', update);
      mq.removeEventListener('change', onMqChange);
    };
  }, []);

  const isDesktop = viewport.w >= 900 && viewport.w >= viewport.h;
  const scale = isDesktop ? Math.min(viewport.w / STAGE_W, viewport.h / STAGE_H) : 1;
  const stageLeft = isDesktop ? (viewport.w - STAGE_W * scale) / 2 : 0;
  const stageTop = 0;

  const designViewportH = isDesktop ? Math.ceil(viewport.h / scale) : STAGE_H;
  const dashboardTopY = 588;
  const dashboardMinHeight = Math.max(430, designViewportH - dashboardTopY);
  const heroStageHeight = isDesktop
    ? Math.max(viewport.h, (dashboardTopY + dashboardMinHeight) * scale)
    : undefined;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-black text-[#f7f7f8]">
      {/* =================================================================== */}
      {/* SECTION 1: TOP NAVIGATION HEADER                                    */}
      {/* =================================================================== */}
      {isDesktop ? (
        <div
          className="pointer-events-none absolute top-0 left-0 right-0 z-30"
          style={{ height: 110 * scale }}
        >
          <div
            className="pointer-events-auto"
            style={{
              position: 'absolute',
              left: stageLeft,
              top: stageTop,
              width: STAGE_W,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            <motion.header
              data-landing-section="1"
              initial={reducedMotion ? false : { opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-between px-[96px] pt-[34px]"
            >
              {/* Left: Violet lightning-bolt logo */}
              <Link
                href="/"
                className="flex items-center gap-3 whitespace-nowrap shrink-0"
                aria-label="Zapline Home"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#a020ff] to-[#7a1cf8] shadow-[0_0_28px_rgba(147,18,255,0.65)]">
                  <Zap className="h-6 w-6 text-white fill-white" />
                </span>
                <span className="font-display text-xl font-bold tracking-tight text-[#f7f7f8]">
                  Zapline
                </span>
              </Link>

              {/* Center: Nav Menu with Home in dark pill */}
              <nav
                aria-label="Main Navigation"
                className="flex items-center gap-2 rounded-full border border-white/10 bg-[#0b0712]/80 px-2 py-1.5 backdrop-blur-md"
              >
                {HERO_MENU.map((item) =>
                  item.href.startsWith('#') ? (
                    <a
                      key={item.label}
                      href={item.href}
                      className={`rounded-full px-5 py-2 text-[15px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        item.active
                          ? 'bg-[#1a1523] text-[#f7f7f8] border border-white/10'
                          : 'text-[#a5a3a8] hover:text-[#f7f7f8]'
                      }`}
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      key={item.label}
                      href={item.href}
                      className="rounded-full px-5 py-2 text-[15px] font-medium text-[#a5a3a8] hover:text-[#f7f7f8] transition-colors whitespace-nowrap shrink-0"
                    >
                      {item.label}
                    </Link>
                  )
                )}
              </nav>

              {/* Right: Violet Get Started pill */}
              <Link
                href="/trade"
                className="rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-7 py-3 text-[15px] font-semibold text-white shadow-[0_0_26px_rgba(147,18,255,0.55)] hover:brightness-110 hover:shadow-[0_0_36px_rgba(160,32,255,0.85)] transition-all whitespace-nowrap shrink-0"
              >
                Get Started
              </Link>
            </motion.header>
          </div>
        </div>
      ) : (
        <header
          data-landing-section="1"
          className="relative z-30 flex items-center justify-between px-4 py-4"
        >
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#a020ff] to-[#7a1cf8] shadow-[0_0_20px_rgba(147,18,255,0.6)]">
              <Zap className="h-5 w-5 text-white fill-white" />
            </span>
            <span className="font-display text-lg font-bold text-[#f7f7f8]">Zapline</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/trade"
              className="rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              Get Started
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/70 text-[#f7f7f8]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>
      )}

      {/* =================================================================== */}
      {/* SECTION 2: ROYAL VIOLET HERO & REAL-DATA DASHBOARD STAGE            */}
      {/* =================================================================== */}
      <section
        id="home"
        data-landing-section="2"
        aria-label="Zapline Royal Violet Hero"
        className="relative w-full overflow-hidden bg-black"
        style={isDesktop ? { minHeight: heroStageHeight } : undefined}
      >
        {/* Sky layer scoped to full hero viewport */}
        <RoyalVioletSky
          isDesktop={isDesktop}
          reducedMotion={reducedMotion}
          stageScale={scale}
          stageLeft={stageLeft}
          stageTop={stageTop}
        />

        {isDesktop ? (
          <div
            className="relative z-10 w-full overflow-hidden"
            style={{ minHeight: heroStageHeight }}
          >
            <div
              style={{
                position: 'absolute',
                left: stageLeft,
                top: stageTop,
                width: STAGE_W,
                minHeight: Math.max(STAGE_H, dashboardTopY + dashboardMinHeight),
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            >
              {/* Centered Hero Headline, Lede & CTA Buttons */}
              <div className="mx-auto mt-[162px] flex max-w-[1040px] flex-col items-center text-center px-6">
                <h1 className="font-display text-[84px] font-bold leading-[1.03] tracking-[-0.03em] text-[#f7f7f8]">
                  <span className="block overflow-hidden">
                    <motion.span
                      className="block"
                      initial={reducedMotion ? false : { y: '100%', opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.62, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <span className="bg-gradient-to-r from-[#c86dff] via-[#a020ff] to-[#7a1cf8] bg-clip-text text-transparent">
                        Zapline
                      </span>{' '}
                      Trade Smarter,
                    </motion.span>
                  </span>
                  <span className="block overflow-hidden">
                    <motion.span
                      className="block"
                      initial={reducedMotion ? false : { y: '100%', opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.62, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    >
                      Faster, Safer.
                    </motion.span>
                  </span>
                </h1>

                <motion.p
                  initial={reducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-6 max-w-[960px] text-[20px] leading-[1.55] text-[#b4b2b8]"
                >
                  The first fully integrated on-chain trading experience. No dashboards, no delays —
                  Zapline empowers you{' '}
                  <br />
                  to trade directly from your favorite DeFi apps and terminals.
                </motion.p>

                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-8 flex items-center justify-center gap-4"
                >
                  <Link
                    href="/trade"
                    className="rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-9 py-3.5 text-[16px] font-semibold text-white shadow-[0_0_32px_rgba(147,18,255,0.58)] hover:brightness-110 hover:shadow-[0_0_44px_rgba(160,32,255,0.88)] transition-all whitespace-nowrap"
                  >
                    Get Started
                  </Link>
                  <a
                    href="#markets-pulse"
                    className="rounded-full border border-white/15 bg-[#120e1a]/90 px-9 py-3.5 text-[16px] font-semibold text-[#f7f7f8] hover:border-[#9312ff]/70 hover:bg-[#1a1326] hover:shadow-[0_0_24px_rgba(147,18,255,0.35)] transition-all whitespace-nowrap"
                  >
                    Learn More
                  </a>
                </motion.div>
              </div>

              {/* Violet-Edged Product Dashboard Panel (1204px wide, centered) */}
              <div
                aria-label="Zapline Live Dashboard Preview"
                style={{
                  position: 'absolute',
                  top: dashboardTopY,
                  left: (STAGE_W - 1204) / 2,
                  width: 1204,
                }}
              >
                <HeroDashboardPreview
                  isMobile={false}
                  reducedMotion={reducedMotion}
                  minHeightPx={dashboardMinHeight}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-col px-4 pb-12">
            {mobileMenuOpen && (
              <nav
                aria-label="Mobile Navigation"
                className="mb-4 rounded-2xl border border-[#9312ff]/40 bg-[#0b0614]/95 p-3 backdrop-blur-xl flex flex-col gap-1"
              >
                {[
                  { label: 'Home', href: '#home' },
                  { label: 'Live Markets Pulse', href: '#markets-pulse' },
                  { label: 'Live Terminal', href: '/trade' },
                  { label: 'All 51 Markets', href: '/markets' },
                  { label: 'Portfolio & ZAP Wallet', href: '/portfolio' },
                  { label: 'Features', href: '#features' },
                  { label: 'Referral & FAQ', href: '#community' },
                ].map((item) =>
                  item.href.startsWith('#') ? (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#f7f7f8] hover:bg-[#9312ff]/20"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#f7f7f8] hover:bg-[#9312ff]/20"
                    >
                      {item.label}
                    </Link>
                  )
                )}
              </nav>
            )}

            {/* Mobile Hero Headline (3 lines) */}
            <div className="mt-8 flex flex-col items-center text-center">
              <h1 className="font-display text-[40px] sm:text-[50px] font-bold leading-[1.08] tracking-[-0.03em] text-[#f7f7f8] max-w-[330px] sm:max-w-[440px]">
                <span className="block bg-gradient-to-r from-[#c86dff] via-[#a020ff] to-[#7a1cf8] bg-clip-text text-transparent">
                  Zapline
                </span>
                <span className="block">Trade Smarter,</span>
                <span className="block">Faster, Safer.</span>
              </h1>

              <p className="mt-4 max-w-[340px] sm:max-w-[460px] text-sm leading-relaxed text-[#a8a6ad]">
                The first fully integrated on-chain trading experience. No dashboards, no delays —
                Zapline empowers you to trade directly from your favorite DeFi apps and terminals.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/trade"
                  className="rounded-full bg-gradient-to-r from-[#a020ff] to-[#7a1cf8] px-7 py-3 text-sm font-semibold text-white shadow-[0_0_24px_rgba(147,18,255,0.55)]"
                >
                  Get Started
                </Link>
                <a
                  href="#markets-pulse"
                  className="rounded-full border border-white/15 bg-[#120e1a]/90 px-7 py-3 text-sm font-semibold text-[#f7f7f8]"
                >
                  Learn More
                </a>
              </div>
            </div>

            {/* Stacked Dashboard Column */}
            <div className="mt-10 w-full" aria-label="Zapline Mobile Dashboard Preview">
              <HeroDashboardPreview isMobile={true} reducedMotion={reducedMotion} />
            </div>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* SECTIONS 3–7: MARKET PULSE, FEATURES, ADVANTAGE, COMMUNITY, FOOTER  */}
      {/* =================================================================== */}
      <LandingSections reducedMotion={reducedMotion} />
    </div>
  );
}
