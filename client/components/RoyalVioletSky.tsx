'use client';

import React, { useEffect, useRef, useState } from 'react';

const GLOW_VIDEO_URL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/e859f229-8ebd-43fb-a5a0-58006ba75327.mp4';

/**
 * Pure black starfield + polar-table violet/magenta planet rim canvas fallback
 * + desktop screen-blended CloudFront glow video (fades in 0.8s when ready).
 * Rule: nothing in the sky is animated in code. Only the video moves it.
 */
export function RoyalVioletSky({
  isDesktop,
  reducedMotion,
  stageScale,
  stageLeft,
  stageTop,
}: {
  isDesktop: boolean;
  reducedMotion: boolean;
  stageScale: number;
  stageLeft: number;
  stageTop: number;
}) {
  const starCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rimCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  // Paint static procedural starfield once per viewport resize (never animated in code)
  useEffect(() => {
    const canvas = starCanvasRef.current;
    if (!canvas) return;

    const paintStars = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      // Deterministic PRNG for clean crisp star distribution
      let seed = 0x5a91f3;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const starCount = Math.min(340, Math.max(120, Math.floor((w * h) / 4800)));
      for (let i = 0; i < starCount; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = rand() < 0.82 ? 0.65 + rand() * 0.6 : 1.2 + rand() * 0.65;
        const alpha = 0.18 + rand() * 0.65;
        ctx.fillStyle = `rgba(247, 247, 248, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    paintStars();
    window.addEventListener('resize', paintStars);
    return () => window.removeEventListener('resize', paintStars);
  }, []);

  // Paint polar-table planet rim fallback canvas (static, used on phones, reduced motion, and before/if video loads)
  useEffect(() => {
    const canvas = rimCanvasRef.current;
    if (!canvas) return;

    const paintRim = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = isDesktop ? 1672 : Math.max(360, window.innerWidth);
      const h = isDesktop ? 717 : 380;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Giant planet sphere centered far below top so its glowing rim arches across the top
      const cx = w * 0.5;
      const radius = isDesktop ? 1420 : w * 1.15;
      const cy = radius + (isDesktop ? 86 : 42);

      // Outer violet/magenta atmospheric corona from polar colour stops
      const outerGlow = ctx.createRadialGradient(cx, cy, radius - 35, cx, cy, radius + (isDesktop ? 260 : 140));
      outerGlow.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
      outerGlow.addColorStop(0.11, 'rgba(255, 224, 255, 0.92)');
      outerGlow.addColorStop(0.15, 'rgba(208, 72, 255, 0.85)');
      outerGlow.addColorStop(0.26, 'rgba(147, 18, 255, 0.56)');
      outerGlow.addColorStop(0.48, 'rgba(110, 14, 214, 0.22)');
      outerGlow.addColorStop(0.75, 'rgba(72, 8, 150, 0.06)');
      outerGlow.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = outerGlow;
      ctx.fillRect(0, 0, w, h);

      // Subtle polar plasma streaks radiating outward along the upper arc
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const polarPalette = [
        'rgba(220, 92, 255, 0.24)',
        'rgba(147, 18, 255, 0.22)',
        'rgba(186, 62, 255, 0.16)',
        'rgba(122, 28, 248, 0.18)',
      ];
      for (let i = 0; i < 42; i++) {
        const t = -0.34 + (i / 41) * 0.68; // Angle across top arc
        const angle = -Math.PI / 2 + t;
        const x1 = cx + Math.cos(angle) * (radius - 2);
        const y1 = cy + Math.sin(angle) * (radius - 2);
        const streakLen = (isDesktop ? 95 : 55) + ((i * 37) % 110);
        const x2 = cx + Math.cos(angle) * (radius + streakLen);
        const y2 = cy + Math.sin(angle) * (radius + streakLen);

        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        grad.addColorStop(0, polarPalette[i % polarPalette.length]);
        grad.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4 + (i % 3) * 0.9;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();

      // Occlude the planet body in deep obsidian-black so the horizon rim stays razor sharp
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
      const bodyGrad = ctx.createRadialGradient(cx, cy - radius * 0.85, 40, cx, cy, radius);
      bodyGrad.addColorStop(0, '#07020e');
      bodyGrad.addColorStop(0.18, '#020005');
      bodyGrad.addColorStop(1, '#000000');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.restore();

      // Crisp incandescent inner rim filament
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 210, 255, 0.78)';
      ctx.lineWidth = isDesktop ? 2.4 : 1.8;
      ctx.shadowColor = '#a020ff';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 1.5, -Math.PI * 0.74, -Math.PI * 0.26);
      ctx.stroke();
      ctx.restore();
    };

    paintRim();
    window.addEventListener('resize', paintRim);
    return () => window.removeEventListener('resize', paintRim);
  }, [isDesktop]);

  const showDesktopVideo = isDesktop && !reducedMotion && !videoFailed;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-black z-0" aria-hidden="true">
      {/* Static procedural starfield filling entire hero viewport */}
      <canvas ref={starCanvasRef} className="absolute inset-0 h-full w-full" />

      {/* Smooth fade to pure black at bottom of hero stage */}
      <div
        className="absolute inset-x-0 bottom-0 h-32 z-10"
        style={{
          background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,1) 100%)',
        }}
      />

      {/* Planet rim layer: exact top 1672x717 design px on desktop, cropped full-width on mobile */}
      {isDesktop ? (
        <div
          style={{
            position: 'absolute',
            left: stageLeft,
            top: stageTop,
            width: 1672 * stageScale,
            height: 717 * stageScale,
          }}
        >
          {/* Polar-table canvas fallback (visible until video fades in, or if video unavailable) */}
          <canvas
            ref={rimCanvasRef}
            className="absolute inset-0 h-full w-full mix-blend-screen transition-opacity duration-700"
            style={{ opacity: videoReady && showDesktopVideo ? 0.22 : 1 }}
          />
          {showDesktopVideo && (
            <video
              src={GLOW_VIDEO_URL}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              onCanPlay={() => setVideoReady(true)}
              onError={() => setVideoFailed(true)}
              className="absolute inset-0 h-full w-full object-cover mix-blend-screen transition-opacity duration-800"
              style={{
                opacity: videoReady ? 1 : 0,
                transitionDuration: '800ms',
              }}
            />
          )}
        </div>
      ) : (
        <div className="absolute inset-x-0 top-0 h-[380px] overflow-hidden">
          <canvas
            ref={rimCanvasRef}
            className="h-full w-full object-cover mix-blend-screen"
          />
        </div>
      )}
    </div>
  );
}
