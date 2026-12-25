import { describe, expect, test } from 'bun:test';
import { zlibSync } from 'fflate';

import { type DecodedImage, decodePng } from './png';
import { judge, measure } from './quality';
import { QUALITY } from './quality-config';

const COLOR_TYPE = { 1: 0, 2: 4, 3: 2, 4: 6 } as const;

/** Minimal PNG encoder for tests: row y uses filter y % 5, so every filter type is exercised. */
function encodePng(img: DecodedImage, bitDepth: 8 | 16 = 8): Uint8Array {
  const { width, height, channels, data } = img;
  const sample = bitDepth / 8;
  const bpp = channels * sample;
  const stride = width * bpp;
  const rows = new Uint8Array(height * stride);
  for (let i = 0; i < data.length; i++) {
    rows[i * sample] = data[i];
    if (sample === 2) rows[i * 2 + 1] = 0x5a; // low byte, dropped by the decoder
  }

  const filtered = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const filter = y % 5;
    filtered[y * (stride + 1)] = filter;
    for (let x = 0; x < stride; x++) {
      const cur = rows[y * stride + x];
      const a = x >= bpp ? rows[y * stride + x - bpp] : 0;
      const b = y > 0 ? rows[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? rows[(y - 1) * stride + x - bpp] : 0;
      const pred = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
      filtered[y * (stride + 1) + 1 + x] = (cur - pred) & 0xff;
    }
  }

  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = bitDepth;
  ihdr[9] = COLOR_TYPE[channels];
  const compressed = zlibSync(filtered);
  // Split the data over two IDAT chunks, as real encoders do.
  const half = compressed.length >> 1;
  return concat([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed.subarray(0, half)),
    chunk('IDAT', compressed.subarray(half)),
    chunk('IEND', new Uint8Array()),
  ]);
}

function paeth(a: number, b: number, c: number) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  new DataView(out.buffer).setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8); // CRC left as zeros; the decoder does not check it
  return out;
}

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Deterministic pseudo-random image. */
function noise(width: number, height: number, channels: DecodedImage['channels'], seed = 1): DecodedImage {
  const data = new Uint8Array(width * height * channels);
  let s = seed;
  for (let i = 0; i < data.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    data[i] = s >> 23;
  }
  return { width, height, channels, data };
}

function gray(width: number, height: number, f: (x: number, y: number) => number): DecodedImage {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = f(x, y);
  return { width, height, channels: 1, data };
}

describe('decodePng', () => {
  for (const channels of [1, 2, 3, 4] as const) {
    test(`round-trips ${channels}-channel 8-bit images with all filters`, () => {
      const img = noise(13, 11, channels, channels);
      const out = decodePng(encodePng(img));
      expect(out.width).toBe(13);
      expect(out.height).toBe(11);
      expect(out.channels).toBe(channels);
      expect(Array.from(out.data)).toEqual(Array.from(img.data));
    });
  }

  test('keeps the high byte of 16-bit samples', () => {
    const img = noise(7, 6, 3);
    expect(Array.from(decodePng(encodePng(img, 16)).data)).toEqual(Array.from(img.data));
  });

  test('rejects non-PNG data', () => {
    expect(() => decodePng(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0]))).toThrow();
  });
});

describe('measure', () => {
  test('brightness is the mean luma', () => {
    expect(measure(gray(10, 10, () => 40)).brightness).toBeCloseTo(40);
    const red: DecodedImage = { width: 1, height: 1, channels: 3, data: new Uint8Array([255, 0, 0]) };
    expect(measure(red).brightness).toBeCloseTo(0.299 * 255);
  });

  test('a flat image has no sharpness; texture has a lot', () => {
    expect(measure(gray(20, 20, () => 128)).sharpness).toBe(0);
    const checker = measure(gray(20, 20, (x, y) => ((x + y) % 2 ? 200 : 50)));
    expect(checker.sharpness).toBeGreaterThan(100_000);
  });

  test('a smooth gradient scores far lower than fine detail', () => {
    const smooth = measure(gray(64, 64, (x) => x * 3));
    const detail = measure(gray(64, 64, (x, y) => 128 + 60 * Math.sin(x * 1.7) * Math.cos(y * 1.3)));
    expect(smooth.sharpness).toBeLessThan(1);
    expect(detail.sharpness).toBeGreaterThan(1000);
  });
});

describe('judge', () => {
  const limits = { size: 224, minBrightness: 40, maxBrightness: 220, minSharpness: 50 };

  test('passes a good photo', () => {
    expect(judge({ brightness: 120, sharpness: 500 }, limits)).toBeNull();
  });

  test('reports darkness before blur', () => {
    expect(judge({ brightness: 10, sharpness: 1 }, limits)).toBe('too_dark');
    expect(judge({ brightness: 240, sharpness: 500 }, limits)).toBe('too_bright');
    expect(judge({ brightness: 120, sharpness: 10 }, limits)).toBe('blurry');
  });

  test('the shipped limits are ordered sensibly', () => {
    expect(QUALITY.minBrightness).toBeLessThan(QUALITY.maxBrightness);
    expect(QUALITY.minSharpness).toBeGreaterThanOrEqual(0);
  });
});
