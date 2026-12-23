import { describe, it, expect } from 'vitest';
import {
  FRAME_FAILED,
  FRAME_LOADED,
  FRAME_LOADING,
  FRAME_PENDING,
  HOOD_SEQUENCE,
  clampFrameIndex,
  computeBackingStore,
  computeDrawRect,
  findNearestLoadedFrame,
  frameFromProgress,
  hoodFrameSrc,
  pickNextFrameToLoad,
} from '../../src/utils/hoodSequence';

describe('HOOD_SEQUENCE config', () => {
  it('matches the audited asset directory and geometry', () => {
    expect(HOOD_SEQUENCE.basePath).toBe('/assets/HOODhiro');
    expect(HOOD_SEQUENCE.prefix).toBe('HOODhiro_');
    expect(HOOD_SEQUENCE.extension).toBe('jpg');
    expect(HOOD_SEQUENCE.frameCount).toBe(50);
    expect(HOOD_SEQUENCE.padding).toBe(3);
    expect(HOOD_SEQUENCE.frameWidth).toBe(782);
    expect(HOOD_SEQUENCE.frameHeight).toBe(522);
  });
});

describe('clampFrameIndex', () => {
  it('clamps below zero and above the last frame', () => {
    expect(clampFrameIndex(-5, 50)).toBe(0);
    expect(clampFrameIndex(999, 50)).toBe(49);
  });

  it('rounds fractional indices', () => {
    expect(clampFrameIndex(12.4, 50)).toBe(12);
    expect(clampFrameIndex(12.6, 50)).toBe(13);
  });

  it('returns 0 for non-finite input or empty sequences', () => {
    expect(clampFrameIndex(Number.NaN, 50)).toBe(0);
    expect(clampFrameIndex(Number.POSITIVE_INFINITY, 50)).toBe(0);
    expect(clampFrameIndex(Number.NEGATIVE_INFINITY, 50)).toBe(0);
    expect(clampFrameIndex(4, 0)).toBe(0);
  });
});

describe('hoodFrameSrc', () => {
  it('zero-pads frame numbers to three digits', () => {
    expect(hoodFrameSrc(0)).toBe('/assets/HOODhiro/HOODhiro_000.jpg');
    expect(hoodFrameSrc(7)).toBe('/assets/HOODhiro/HOODhiro_007.jpg');
    expect(hoodFrameSrc(49)).toBe('/assets/HOODhiro/HOODhiro_049.jpg');
  });

  it('clamps out-of-range indices before building the URL', () => {
    expect(hoodFrameSrc(-1)).toBe('/assets/HOODhiro/HOODhiro_000.jpg');
    expect(hoodFrameSrc(500)).toBe('/assets/HOODhiro/HOODhiro_049.jpg');
  });
});

describe('frameFromProgress', () => {
  it('maps the endpoints to the first and last frame', () => {
    expect(frameFromProgress(0, 50)).toBe(0);
    expect(frameFromProgress(1, 50)).toBe(49);
  });

  it('maps the midpoint to a middle frame', () => {
    expect(frameFromProgress(0.5, 50)).toBe(25);
  });

  it('shares both endpoint frames instead of only the first', () => {
    expect(frameFromProgress(0.01, 50)).toBe(0);
    expect(frameFromProgress(0.99, 50)).toBe(49);
  });

  it('clamps progress outside 0..1 and tolerates bad input', () => {
    expect(frameFromProgress(-2, 50)).toBe(0);
    expect(frameFromProgress(3, 50)).toBe(49);
    expect(frameFromProgress(Number.NaN, 50)).toBe(0);
  });

  it('is monotonic across a fine sweep', () => {
    let previous = -1;
    for (let step = 0; step <= 1000; step += 1) {
      const frame = frameFromProgress(step / 1000, 50);
      expect(frame).toBeGreaterThanOrEqual(previous);
      previous = frame;
    }
  });
});

describe('pickNextFrameToLoad', () => {
  const fresh = () => new Uint8Array(50);

  it('requests frame 0 first from a cold start', () => {
    expect(pickNextFrameToLoad(fresh(), 0, 50)).toBe(0);
  });

  it('expands outward from the playhead, ahead before behind', () => {
    const status = fresh();
    status[20] = FRAME_LOADING;
    expect(pickNextFrameToLoad(status, 20, 50)).toBe(21);
    status[21] = FRAME_LOADING;
    expect(pickNextFrameToLoad(status, 20, 50)).toBe(19);
  });

  it('skips frames already loading, loaded, or failed', () => {
    const status = fresh();
    status[10] = FRAME_LOADING;
    status[11] = FRAME_LOADED;
    status[12] = FRAME_FAILED;
    // Ahead neighbour 11 is settled, so the nearest pending frame is 9 behind.
    expect(pickNextFrameToLoad(status, 10, 50)).toBe(9);
    status[9] = FRAME_LOADED;
    status[8] = FRAME_LOADED;
    // Behind is settled out to 8, 12 is failed, so 13 is next forward.
    expect(pickNextFrameToLoad(status, 10, 50)).toBe(13);
  });

  it('returns -1 when nothing is pending and handles empty sequences', () => {
    const done = new Uint8Array(50).fill(FRAME_LOADED);
    expect(pickNextFrameToLoad(done, 25, 50)).toBe(-1);
    expect(pickNextFrameToLoad(fresh(), 0, 0)).toBe(-1);
  });

  it('prefers the closer side once the nearest neighbours are covered', () => {
    const status = fresh();
    for (let i = 5; i <= 35; i += 1) status[i] = FRAME_LOADED;
    expect(pickNextFrameToLoad(status, 25, 50)).toBe(36);
    status[36] = FRAME_LOADING;
    // 37 is nearer (distance 12) than the closest pending frame behind (4).
    expect(pickNextFrameToLoad(status, 25, 50)).toBe(37);
  });
});

describe('findNearestLoadedFrame', () => {
  it('returns the target when it is loaded', () => {
    const status = new Uint8Array(50);
    status[30] = FRAME_LOADED;
    expect(findNearestLoadedFrame(status, 30, 50)).toBe(30);
  });

  it('falls back to the nearest loaded neighbour while the target loads', () => {
    const status = new Uint8Array(50);
    status[10] = FRAME_LOADED;
    status[14] = FRAME_LOADED;
    expect(findNearestLoadedFrame(status, 13, 50)).toBe(14);
  });

  it('does not point at a frame that is still loading without its image', () => {
    const status = new Uint8Array(50);
    status[11] = FRAME_LOADING;
    status[9] = FRAME_LOADED;
    expect(findNearestLoadedFrame(status, 10, 50)).toBe(9);
  });

  it('respects travel direction on ties', () => {
    const status = new Uint8Array(50);
    status[9] = FRAME_LOADED;
    status[11] = FRAME_LOADED;
    expect(findNearestLoadedFrame(status, 10, 50, 1)).toBe(11);
    expect(findNearestLoadedFrame(status, 10, 50, -1)).toBe(9);
  });

  it('returns -1 when nothing has loaded', () => {
    expect(findNearestLoadedFrame(new Uint8Array(50), 10, 60)).toBe(-1);
    expect(findNearestLoadedFrame(new Uint8Array(50), 10, 50)).toBe(-1);
  });
});

describe('computeDrawRect', () => {
  it('covers a 16:9 desktop viewport without distortion', () => {
    const rect = computeDrawRect(782, 522, 1600, 900);
    expect(rect.dw).toBe(1600);
    expect(rect.dh).toBe(1068);
    expect(rect.dx).toBe(0);
    expect(rect.dy).toBe(-84);
    expect(rect.dw / rect.dh).toBeCloseTo(782 / 522, 3);
  });

  it('covers a 4:3 landscape viewport', () => {
    const rect = computeDrawRect(782, 522, 1024, 768);
    // Scale = 768 / 522 = 1.4713 -> 1151 x 768, centred 63 px off each side.
    expect(rect.dw).toBe(1151);
    expect(rect.dh).toBe(768);
    expect(rect.dx).toBe(-63);
    expect(rect.dy).toBe(0);
  });

  it('covers a phone portrait viewport, keeping the corridor centred', () => {
    const rect = computeDrawRect(782, 522, 390, 844);
    expect(rect.dw).toBe(1264);
    expect(rect.dh).toBe(844);
    expect(rect.dx).toBe(-437);
    expect(rect.dy).toBe(0);
    expect(rect.dw / rect.dh).toBeCloseTo(782 / 522, 3);
  });

  it('guards absurdly narrow viewports from a sliver crop', () => {
    const rect = computeDrawRect(782, 522, 100, 2000);
    // Scale capped at 100 / (782 * 0.25) = 0.5115 -> 400 x 267, centred vertically.
    expect(rect.dw).toBe(400);
    expect(rect.dh).toBe(267);
    expect(rect.dx).toBe(-150);
    expect(rect.dy).toBe(867);
    expect(rect.dw / rect.dh).toBeCloseTo(782 / 522, 2);
  });

  it('returns a zero rect for invalid inputs', () => {
    expect(computeDrawRect(0, 522, 100, 100)).toEqual({ dx: 0, dy: 0, dw: 0, dh: 0 });
    expect(computeDrawRect(782, 522, 0, 100)).toEqual({ dx: 0, dy: 0, dw: 0, dh: 0 });
  });
});

describe('computeBackingStore', () => {
  it('caps device pixel ratio at 2', () => {
    const store = computeBackingStore(1000, 800, 3, 10_000_000);
    expect(store.ratio).toBe(2);
    expect(store.width).toBe(2000);
    expect(store.height).toBe(1600);
  });

  it('budgets total pixels so a 4K viewport does not allocate a 4K canvas', () => {
    const store = computeBackingStore(3840, 2160, 2, 2_400_000);
    expect(store.width * store.height).toBeLessThanOrEqual(2_400_000 + 4000);
    expect(store.ratio).toBeLessThan(2);
    expect(store.ratio).toBeGreaterThan(0.5);
  });

  it('never drops below a 1x-equivalent half ratio', () => {
    const store = computeBackingStore(7680, 4320, 2, 100_000);
    expect(store.ratio).toBe(0.5);
  });

  it('keeps hi-dpi phones crisp within the pixel budget', () => {
    const store = computeBackingStore(390, 844, 3, 2_400_000);
    expect(store.ratio).toBe(2);
    expect(store.width).toBe(780);
    expect(store.height).toBe(1688);
  });

  it('returns an empty store for zero-size boxes', () => {
    expect(computeBackingStore(0, 844, 2)).toEqual({ width: 0, height: 0, ratio: 1 });
  });
});
