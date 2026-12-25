export type Rect = { x: number; y: number; size: number };

/**
 * The square of the photo that the on-screen guide frame covers.
 * The camera preview fills its view ("cover"): the photo is scaled until it covers the view
 * and centered, so the view shows the photo's middle. `frame` is in view points, relative to the
 * preview view; the result is in photo pixels, clamped to the photo.
 */
export function frameToPhoto(
  photo: { width: number; height: number },
  view: { width: number; height: number },
  frame: Rect,
): Rect {
  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const offsetX = (view.width - photo.width * scale) / 2;
  const offsetY = (view.height - photo.height * scale) / 2;
  const size = Math.min(Math.round(frame.size / scale), photo.width, photo.height);
  const x = Math.round((frame.x - offsetX) / scale);
  const y = Math.round((frame.y - offsetY) / scale);
  return {
    x: Math.min(Math.max(x, 0), photo.width - size),
    y: Math.min(Math.max(y, 0), photo.height - size),
    size,
  };
}
