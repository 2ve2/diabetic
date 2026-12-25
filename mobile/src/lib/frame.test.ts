import { describe, expect, test } from 'bun:test';

import { frameToPhoto } from './frame';

const photo = { width: 3024, height: 4032 }; // portrait 3:4

describe('frameToPhoto', () => {
  test('a square preview framed edge to edge gives the center square (the old behaviour)', () => {
    expect(frameToPhoto(photo, { width: 350, height: 350 }, { x: 0, y: 0, size: 350 })).toEqual({
      x: 0,
      y: 504,
      size: 3024,
    });
  });

  test('a 3:4 preview maps the frame by plain scaling', () => {
    // 390 x 520 view; frame inset 24 points on each side, centered vertically.
    const r = frameToPhoto(photo, { width: 390, height: 520 }, { x: 24, y: 89, size: 342 });
    const s = 3024 / 390;
    expect(r.size).toBe(Math.round(342 * s));
    expect(r.x).toBe(Math.round(24 * s));
    expect(r.y).toBe(Math.round(89 * s));
  });

  test('a tall full-screen preview crops the sides of the photo', () => {
    // 390 x 844 view: scale = 844/4032, photo shown 633 wide, 121.5 cut on each side.
    const r = frameToPhoto(photo, { width: 390, height: 844 }, { x: 24, y: 251, size: 342 });
    const scale = 844 / 4032;
    expect(r.size).toBe(Math.round(342 / scale));
    expect(r.x).toBe(Math.round((24 + 121.5) / scale));
    expect(r.y).toBe(Math.round(251 / scale));
  });

  test('stays inside the photo', () => {
    const r = frameToPhoto(photo, { width: 390, height: 520 }, { x: -50, y: 400, size: 600 });
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y + r.size).toBeLessThanOrEqual(photo.height);
    expect(r.x + r.size).toBeLessThanOrEqual(photo.width);
  });
});
