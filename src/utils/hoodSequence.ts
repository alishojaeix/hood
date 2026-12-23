/**
 * Pure helpers for the HOODhiro scroll-driven hero sequence.
 *
 * Everything in this module is free of DOM/React/GSAP dependencies so the
 * scroll -> frame mapping, preload ordering and canvas layout math can be
 * unit tested in isolation (see tests/unit/hoodSequence.test.ts).
 */

export interface HoodSequenceConfig {
  /** Public URL directory holding the frames (served from `public/`). */
  basePath: string;
  /** Filename prefix placed before the zero-padded frame index. */
  prefix: string;
  /** File extension without the leading dot. */
  extension: string;
  /** Total number of frames in the sequence. */
  frameCount: number;
  /** Zero-padding width of the numeric frame index. */
  padding: number;
  /** Natural pixel width of every frame (identical across the sequence). */
  frameWidth: number;
  /** Natural pixel height of every frame (identical across the sequence). */
  frameHeight: number;
}

/**
 * Audited sequence: public/assets/HOODhiro/HOODhiro_000.jpg - HOODhiro_049.jpg,
 * 50 frames, every frame 782 x 522 px (~5.22 MiB total).
 */
export const HOOD_SEQUENCE: HoodSequenceConfig = {
  basePath: '/assets/HOODhiro',
  prefix: 'HOODhiro_',
  extension: 'jpg',
  frameCount: 50,
  padding: 3,
  frameWidth: 782,
  frameHeight: 522,
};

/** Frame load status flags stored in a compact Uint8Array. */
export const FRAME_PENDING = 0;
export const FRAME_LOADING = 1;
export const FRAME_LOADED = 2;
export const FRAME_FAILED = 3;

export type ScrollDirection = 1 | -1;

/** Clamp an arbitrary numeric index into the valid frame range. */
export function clampFrameIndex(index: number, frameCount: number): number {
  if (!Number.isFinite(index) || frameCount <= 0) return 0;
  const last = frameCount - 1;
  return Math.min(Math.max(Math.round(index), 0), last);
}

/** Resolve the public URL for a frame index (clamped into range). */
export function hoodFrameSrc(index: number, config: HoodSequenceConfig = HOOD_SEQUENCE): string {
  const safeIndex = clampFrameIndex(index, config.frameCount);
  const numeric = String(safeIndex).padStart(config.padding, '0');
  return `${config.basePath}/${config.prefix}${numeric}.${config.extension}`;
}

/**
 * Map normalised scroll progress (0..1) to a frame index.
 * Both endpoints get a fair share: frame 0 is shown for the first half step,
 * the last frame for the final half step, which avoids a "dead" tail frame.
 */
export function frameFromProgress(progress: number, frameCount: number): number {
  if (!Number.isFinite(frameCount) || frameCount <= 1) return 0;
  const clamped = Number.isFinite(progress) ? Math.min(Math.max(progress, 0), 1) : 0;
  return clampFrameIndex(clamped * (frameCount - 1), frameCount);
}

/**
 * Pick the next frame to request: the pending frame nearest to the current
 * playback position. Ties are broken forward (the story flows forward), so
 * frames ahead of the viewer arrive first while rewinding stays covered.
 * Returns -1 when nothing is pending.
 */
export function pickNextFrameToLoad(
  status: ArrayLike<number>,
  currentIndex: number,
  frameCount: number
): number {
  if (frameCount <= 0) return -1;
  const start = clampFrameIndex(currentIndex, frameCount);
  if (status[start] === FRAME_PENDING) return start;
  for (let distance = 1; distance < frameCount; distance += 1) {
    const ahead = start + distance;
    if (ahead < frameCount && status[ahead] === FRAME_PENDING) return ahead;
    const behind = start - distance;
    if (behind >= 0 && status[behind] === FRAME_PENDING) return behind;
  }
  return -1;
}

/**
 * Nearest already-loaded frame to fall back to while the exact target frame
 * is still downloading. Searches in travel direction first, then the other
 * way. Returns -1 when no frame has loaded yet.
 */
export function findNearestLoadedFrame(
  status: ArrayLike<number>,
  targetIndex: number,
  frameCount: number,
  direction: ScrollDirection = 1
): number {
  if (frameCount <= 0) return -1;
  const target = clampFrameIndex(targetIndex, frameCount);
  if (status[target] === FRAME_LOADED) return target;
  for (let distance = 1; distance < frameCount; distance += 1) {
    const ahead = target + distance * direction;
    if (ahead >= 0 && ahead < frameCount && status[ahead] === FRAME_LOADED) return ahead;
    const behind = target - distance * direction;
    if (behind >= 0 && behind < frameCount && status[behind] === FRAME_LOADED) return behind;
  }
  return -1;
}

export interface DrawRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Geometry for drawing a frame "cover"-style inside the canvas, with one
 * guard: on very tall/narrow viewports a pure cover crop would show only a
 * sliver of the 3:2 composition, so the scale is capped to keep at least
 * `minVisibleWidthFraction` of the frame width on screen (the remainder is
 * letterboxed against the dark hero background — never stretched, never
 * distorted). On landscape viewports the guard is inert and pure cover wins.
 */
export function computeDrawRect(
  frameWidth: number,
  frameHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  minVisibleWidthFraction = 0.25
): DrawRect {
  if (frameWidth <= 0 || frameHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return { dx: 0, dy: 0, dw: 0, dh: 0 };
  }
  const minFraction = Math.min(Math.max(minVisibleWidthFraction, 0.1), 1);
  const coverScale = Math.max(canvasWidth / frameWidth, canvasHeight / frameHeight);
  const limitedScale = canvasWidth / (frameWidth * minFraction);
  const scale = Math.min(coverScale, limitedScale);
  const dw = Math.round(frameWidth * scale);
  const dh = Math.round(frameHeight * scale);
  return {
    dx: Math.round((canvasWidth - dw) / 2),
    dy: Math.round((canvasHeight - dh) / 2),
    dw,
    dh,
  };
}

export interface BackingStore {
  width: number;
  height: number;
  /** Effective ratio of backing-store pixels per CSS pixel. */
  ratio: number;
}

/**
 * Canvas backing-store size for a CSS box. DPR is capped at 2 and total
 * pixels are budgeted (default ~2.4 MP) because the source frames are only
 * 782 x 522 — allocating a 4K/retina backing store would cost memory and
 * fill-rate with zero extra detail.
 */
export function computeBackingStore(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maxPixels = 2_400_000
): BackingStore {
  if (!(cssWidth > 0) || !(cssHeight > 0)) {
    return { width: 0, height: 0, ratio: 1 };
  }
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const cappedDpr = Math.min(Math.max(dpr, 1), 2);
  const pixelBudgetRatio = Math.sqrt(Math.max(maxPixels, 1) / (cssWidth * cssHeight));
  const ratio = Math.max(0.5, Math.min(cappedDpr, pixelBudgetRatio));
  return {
    width: Math.max(1, Math.round(cssWidth * ratio)),
    height: Math.max(1, Math.round(cssHeight * ratio)),
    ratio,
  };
}
