import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { frameToPhoto, type Rect, type Size } from './frame';
import { decodePng } from './png';
import { judge, measure, type QualityIssue } from './quality';
import { QUALITY } from './quality-config';

// The server resizes to 224x224; a bit more keeps detail for the on-device history.
const OUTPUT_SIZE = 768;

/** The camera preview's size and the guide frame inside it, in points. */
export type CropPreview = { view: Size; frame: Rect };

/**
 * Crop a square from a photo and shrink it.
 * With `preview`, the square is what the guide frame covered on the camera preview
 * (see `frameToPhoto`). Without it, the center square (photos picked from the library).
 * Pass 0 for an unknown width or height.
 */
export async function cropToSquare(
  uri: string,
  width: number,
  height: number,
  preview?: CropPreview,
): Promise<string> {
  if (!width || !height) {
    // The image picker may not know the size; read it from the image.
    const probe = await ImageManipulator.manipulate(uri).renderAsync();
    width = probe.width;
    height = probe.height;
  }
  const photo = { width, height };
  const side = Math.min(width, height);
  const region = preview
    ? frameToPhoto(photo, preview.view, preview.frame)
    : { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), size: side };
  const ctx = ImageManipulator.manipulate(uri);
  ctx
    .crop({ originX: region.x, originY: region.y, width: region.size, height: region.size })
    .resize({ width: OUTPUT_SIZE, height: OUTPUT_SIZE });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return saved.uri;
}

/**
 * Check a cropped photo for darkness, glare and blur before upload.
 * Returns null when the photo is fine, and also when the check itself fails:
 * a bug here must never stop the user from getting a result.
 */
export async function checkQuality(uri: string): Promise<QualityIssue | null> {
  let small: string | undefined;
  try {
    const ctx = ImageManipulator.manipulate(uri);
    ctx.resize({ width: QUALITY.size, height: QUALITY.size });
    const image = await ctx.renderAsync();
    small = (await image.saveAsync({ format: SaveFormat.PNG })).uri;
    const decoded = decodePng(await new File(small).bytes());
    if (decoded.width !== QUALITY.size || decoded.height !== QUALITY.size) {
      // The limits were tuned at QUALITY.size; another size would skew the sharpness score.
      if (__DEV__) console.warn(`quality check skipped: got ${decoded.width}x${decoded.height}`);
      return null;
    }
    return judge(measure(decoded));
  } catch (e) {
    if (__DEV__) console.warn('quality check failed', e);
    return null;
  } finally {
    deleteQuietly(small);
  }
}

/** Remove a temporary photo from the cache. Never throws. */
export function deleteQuietly(uri: string | undefined) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}
