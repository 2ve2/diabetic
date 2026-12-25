/**
 * Photo quality limits, checked on the device before upload.
 * Measured on the cropped square shrunk to `size` x `size` (the model's input size).
 * Tuned with `scripts/quality/` (see the README there) and deliberately loose:
 * a wrongly rejected photo blocks a check, while a slightly soft one still works.
 *
 * Tuning run 2026-12-25 (share rejected):
 *   real photos: SCIN feet 1.3% (two out-of-focus shots), SCIN hands, Mendeley phone feet, FUSeg 0%;
 *   blur sigma 10 at 768 px 99–100%, sigma 6 52–58% (FUSeg 1.5%);
 *   brightness x0.12 100%, x0.25 83–100%; washed out 4–9%.
 */
export type QualityLimits = {
  size: number;
  minBrightness: number;
  maxBrightness: number;
  minSharpness: number;
};

export const QUALITY: QualityLimits = {
  size: 224,
  minBrightness: 40, // mean luma 0–255; darkest real photo in the run was 47 at p1
  maxBrightness: 225, // real photos reached 194 at p99
  minSharpness: 4, // Laplacian variance; smooth but sharp skin can be as low as ~5
};
