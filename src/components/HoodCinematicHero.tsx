import React, { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  FRAME_FAILED,
  FRAME_LOADED,
  FRAME_LOADING,
  FRAME_PENDING,
  HOOD_SEQUENCE,
  computeBackingStore,
  computeDrawRect,
  findNearestLoadedFrame,
  frameFromProgress,
  hoodFrameSrc,
  pickNextFrameToLoad,
} from '../utils/hoodSequence';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

/** How many viewport-heights of scrolling keep the hero pinned (scrub range). */
const SCROLL_DISTANCE_VH = 3.2;
/** Tiny catch-up time (seconds) so trackpad/wheel steps never snap abruptly. */
const SCRUB_SECONDS = 0.4;
/** Simultaneous image requests - keeps the network busy without flooding it. */
const MAX_CONCURRENT_LOADS = 4;
/** Canvas backing-store budget; source frames are 782 x 522 so >2.4MP adds nothing. */
const MAX_BACKING_PIXELS = 2_400_000;
/** Deep black used behind every frame and for the letterbox safety bars. */
const HERO_BG = '#050505';
/** Share of total scroll progress over which the opening lockup fades away. */
const OVERLAY_FADE_END = 0.12;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const SCENE_LABEL = 'نمای سینمایی از راهروی نمایشگرها تا فضای کاری تیم طراحی';

interface HoodCinematicHeroProps {
  /** Small CMS kicker above the headline (opening lockup only). */
  kicker: string;
  /** CMS homepage heading (H1). */
  title: string;
  /** Short CMS supporting line under the headline. */
  tagline: string;
  /** Primary CTA label (existing heroCtaText). */
  ctaLabel: string;
  /** Secondary CTA label (existing hard-coded project-order action). */
  secondaryCtaLabel: string;
  onExploreWork: () => void;
  onStartProject: () => void;
}

/**
 * HOOD cinematic scroll-driven hero.
 *
 * The audited 50-frame sequence (public/assets/HOODhiro, 782 x 522) paints to
 * a single canvas while GSAP ScrollTrigger pins the section and scrubs the
 * journey. Frames are fetched progressively around the playhead, drawing
 * happens only when the frame under the viewer changes, and reduced-motion
 * visitors get a static still without pinning.
 */
export const HoodCinematicHero: React.FC<HoodCinematicHeroProps> = ({
  kicker,
  title,
  tagline,
  ctaLabel,
  secondaryCtaLabel,
  onExploreWork,
  onStartProject,
}) => {
  const headingId = useId();
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const cueRef = useRef<HTMLDivElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  });
  const [firstFrameReady, setFirstFrameReady] = useState(false);

  // Follow live OS/assistive preference changes without a reload.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // ---------------------------------------------------------------------------
  // Canvas sequence: priority preloading, single reused canvas, on-demand paint
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;

    const { frameCount, frameWidth, frameHeight } = HOOD_SEQUENCE;
    const images: Array<HTMLImageElement | undefined> = new Array(frameCount);
    const status = new Uint8Array(frameCount);
    let disposed = false;
    let frameIndex = 0;
    let drawnFrame = -1;
    let pendingRaf = 0;
    let inFlight = 0;
    let generation = 0;
    let drawWidth = 0;
    let drawHeight = 0;
    let drawGeometry = { dx: 0, dy: 0, dw: 0, dh: 0 };

    const scheduleDraw = () => {
      if (disposed || pendingRaf !== 0) return;
      if (typeof window.requestAnimationFrame === 'function') {
        pendingRaf = window.requestAnimationFrame(() => {
          pendingRaf = 0;
          draw();
        });
      } else {
        draw();
      }
    };

    const resizeCanvas = () => {
      const rect = section.getBoundingClientRect();
      const backing = computeBackingStore(rect.width, rect.height, window.devicePixelRatio || 1);
      if (backing.width === 0 || backing.height === 0) return;
      if (canvas.width !== backing.width || canvas.height !== backing.height) {
        canvas.width = backing.width;
        canvas.height = backing.height;
        drawnFrame = -1;
      }
      drawWidth = backing.width;
      drawHeight = backing.height;
      drawGeometry = computeDrawRect(frameWidth, frameHeight, drawWidth, drawHeight);
    };

    const draw = () => {
      if (disposed || drawWidth === 0 || drawHeight === 0) return;
      const resolved = status[frameIndex] === FRAME_LOADED ? frameIndex : findNearestLoadedFrame(status, frameIndex, frameCount);
      if (resolved < 0) {
        context.fillStyle = HERO_BG;
        context.fillRect(0, 0, drawWidth, drawHeight);
        drawnFrame = -1;
        return;
      }
      if (drawnFrame === resolved) return;
      const image = images[resolved];
      if (!image) return;
      context.fillStyle = HERO_BG;
      context.fillRect(0, 0, drawWidth, drawHeight);
      context.drawImage(image, drawGeometry.dx, drawGeometry.dy, drawGeometry.dw, drawGeometry.dh);
      drawnFrame = resolved;
    };

    const pump = () => {
      if (disposed) return;
      while (inFlight < MAX_CONCURRENT_LOADS) {
        const next = pickNextFrameToLoad(status, frameIndex, frameCount);
        if (next < 0) return;
        status[next] = FRAME_LOADING;
        inFlight += 1;
        const requestGeneration = generation;
        const img = new Image();
        img.decoding = 'async';
        images[next] = img;
        img.onload = () => {
          inFlight -= 1;
          if (requestGeneration !== generation) return;
          status[next] = FRAME_LOADED;
          if (next === 0 || status[0] === FRAME_FAILED) setFirstFrameReady(true);
          if (next === frameIndex || next === 0) {
            drawnFrame = -1;
            scheduleDraw();
          }
          pump();
        };
        img.onerror = () => {
          inFlight -= 1;
          if (requestGeneration !== generation) return;
          status[next] = FRAME_FAILED;
          pump();
        };
        img.src = hoodFrameSrc(next);
      }
    };

    // ---- Layout: one canvas, backing store capped, repaint on size change ---
    const handleResize = () => {
      resizeCanvas();
      scheduleDraw();
    };
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(section);
    window.addEventListener('resize', handleResize, { passive: true });

    setFirstFrameReady(false);
    resizeCanvas();
    pump();
    scheduleDraw();

    // ---- GSAP ScrollTrigger: pin the stage and scrub the playhead ----------
    // The scroll-tied tween resolves the discrete frame index along normalized
    // progress; a short scrub catch-up keeps wheel/trackpad/touch continuous.
    const playhead = { frame: 0 };
    const animationContext = gsap.context(() => {
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: () => `+=${Math.round(window.innerHeight * SCROLL_DISTANCE_VH)}`,
          pin: true,
          pinSpacing: true,
          anticipatePin: 1,
          scrub: SCRUB_SECONDS,
          invalidateOnRefresh: true,
          onRefresh: (self) => {
            frameIndex = frameFromProgress(self.progress, frameCount);
            scheduleDraw();
            pump();
          },
        },
      });

      timeline.fromTo(
        playhead,
        { frame: 0 },
        {
          frame: frameCount - 1,
          duration: 1,
          immediateRender: true,
          onUpdate: () => {
            const next = Math.round(playhead.frame);
            if (next !== frameIndex) {
              frameIndex = next;
              scheduleDraw();
              pump();
            }
          },
        },
        0
      );

      if (overlayRef.current) {
        timeline.to(overlayRef.current, { autoAlpha: 0, duration: OVERLAY_FADE_END }, 0);
      }
      if (cueRef.current) {
        timeline.to(cueRef.current, { autoAlpha: 0, duration: OVERLAY_FADE_END * 0.55 }, 0);
      }
    }, section);

    return () => {
      disposed = true;
      generation += 1;
      if (pendingRaf !== 0 && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(pendingRaf);
        pendingRaf = 0;
      }
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      for (let i = 0; i < frameCount; i += 1) {
        const img = images[i];
        if (img) {
          img.onload = null;
          img.onerror = null;
        }
        images[i] = undefined;
      }
      animationContext.revert();
    };
  }, [reducedMotion]);

  const lockup = (
    <>
      <span className="font-label text-label-md font-bold tracking-[0.28em] text-dark-on-surface-variant">
        {kicker}
      </span>
      <h1
        id={headingId}
        className="mt-4 max-w-4xl font-display text-[32px] leading-[44px] font-black tracking-tight text-dark-on-surface text-balance sm:text-[52px] sm:leading-[64px] lg:text-[64px] lg:leading-[76px]"
      >
        {title}
      </h1>
      <p className="mt-4 max-w-2xl font-body text-body-lg text-dark-on-surface-variant text-pretty">
        {tagline}
      </p>
      <div className="pointer-events-auto mt-8 flex flex-wrap items-center justify-center gap-gutter-md">
        <button
          type="button"
          onClick={onExploreWork}
          className="px-gutter-lg py-gutter-sm rounded-full bg-dark-on-surface text-dark-surface-container-lowest font-label text-label-lg font-bold hover:bg-dark-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {ctaLabel}
        </button>
        <button
          type="button"
          onClick={onStartProject}
          className="px-gutter-lg py-gutter-sm rounded-full border border-dark-outline-variant bg-dark-surface-container-lowest/40 text-dark-on-surface font-label text-label-lg font-bold hover:border-dark-on-surface transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {secondaryCtaLabel}
        </button>
      </div>
    </>
  );

  // Reduced motion: a static, accessible still of the final workspace reveal
  // with the lockup on a readable card. No pinning, no canvas loop.
  if (reducedMotion) {
    return (
      <section
        ref={sectionRef}
        aria-labelledby={headingId}
        className="relative isolate w-full overflow-hidden bg-dark-surface-container-lowest"
      >
        <img
          src={hoodFrameSrc(HOOD_SEQUENCE.frameCount - 1)}
          alt={SCENE_LABEL}
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative z-10 flex min-h-[100svh] items-center justify-center px-gutter-lg py-section">
          <div className="flex max-w-3xl flex-col items-center rounded-2xl border border-dark-outline-variant/50 bg-dark-surface-container-lowest/80 px-gutter-lg py-10 text-center backdrop-blur-md sm:px-12">
            {lockup}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      className="relative isolate h-[100svh] w-full overflow-hidden bg-dark-surface-container-lowest"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={SCENE_LABEL}
        className={`absolute inset-0 h-full w-full transition-opacity duration-700 ease-out ${
          firstFrameReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Opening lockup over frame 0; dissolves as the camera starts moving */}
      <div
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-gutter-lg text-center"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(5,5,5,0.78)_0%,rgba(5,5,5,0.42)_48%,rgba(5,5,5,0)_78%)]"
        />
        {lockup}
      </div>

      {/* Quiet scroll cue, gone once the journey has begun */}
      <div
        ref={cueRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-6 z-10 flex flex-col items-center gap-1.5 text-dark-on-surface-variant"
      >
        <span className="font-label text-label-sm font-bold tracking-[0.24em]">اسکرول کنید</span>
        <span className="material-symbols-outlined animate-bounce text-[22px]">expand_more</span>
      </div>
    </section>
  );
};
