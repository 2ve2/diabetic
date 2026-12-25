import { QUALITY, type QualityLimits } from './quality-config';
import type { DecodedImage } from './png';

export type QualityIssue = 'too_dark' | 'too_bright' | 'blurry';

export type QualityMeasures = {
  /** Mean luma, 0–255. */
  brightness: number;
  /** Variance of the 4-neighbour Laplacian of the luma. Low means blurry. */
  sharpness: number;
};

/** Brightness and sharpness of a small decoded image (alpha is ignored). */
export function measure(img: DecodedImage): QualityMeasures {
  const { width: w, height: h, channels: ch, data } = img;
  const luma = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    const p = i * ch;
    const y = ch >= 3 ? 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] : data[p];
    luma[i] = y;
    sum += y;
  }

  let n = 0;
  let s = 0;
  let s2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - w] - luma[i + w];
      s += lap;
      s2 += lap * lap;
      n++;
    }
  }
  const mean = n ? s / n : 0;
  return { brightness: sum / (w * h), sharpness: n ? s2 / n - mean * mean : 0 };
}

/** The first problem found, or null. Darkness is reported before blur, since dark photos also look flat. */
export function judge(m: QualityMeasures, limits: QualityLimits = QUALITY): QualityIssue | null {
  if (m.brightness < limits.minBrightness) return 'too_dark';
  if (m.brightness > limits.maxBrightness) return 'too_bright';
  if (m.sharpness < limits.minSharpness) return 'blurry';
  return null;
}
