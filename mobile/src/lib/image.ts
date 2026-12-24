import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

// The server resizes to 224x224; a bit more keeps detail for the on-device history.
const OUTPUT_SIZE = 768;

/**
 * Crop the center square of a photo and shrink it.
 * The camera preview is a square view showing the center of the sensor image,
 * so the center square of the photo is what the user saw inside the frame.
 */
export async function cropToSquare(uri: string, width: number, height: number): Promise<string> {
  const side = Math.min(width, height);
  const ctx = ImageManipulator.manipulate(uri);
  ctx
    .crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side })
    .resize({ width: OUTPUT_SIZE, height: OUTPUT_SIZE });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return saved.uri;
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
