"""Turn uploaded image bytes into the model's input tensor, entirely in memory.

Matches training: square crop, resized to img_size, RGB float32 in 0-255,
no normalization (the model has its own preprocessing layers).
"""

import io

import numpy as np
from PIL import Image, ImageOps

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_PIXELS = 40_000_000  # ~40 MP; larger is refused before decoding


class InvalidImage(ValueError):
    pass


def load_image(data: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(data))
        if img.format not in ALLOWED_FORMATS:
            raise InvalidImage(f"unsupported format {img.format}")
        if img.width * img.height > MAX_PIXELS:
            raise InvalidImage("image too large")
        img.load()
    except InvalidImage:
        raise
    except Exception as e:  # Pillow raises many types for corrupt input
        raise InvalidImage("cannot decode image") from e
    # Apply the camera's EXIF rotation, then drop all metadata by converting.
    return ImageOps.exif_transpose(img).convert("RGB")


def center_square(img: Image.Image) -> Image.Image:
    w, h = img.size
    side = min(w, h)
    left, top = (w - side) // 2, (h - side) // 2
    return img.crop((left, top, left + side, top + side))


def to_tensor(data: bytes, size: int) -> np.ndarray:
    img = center_square(load_image(data)).resize((size, size), Image.BILINEAR)
    return np.asarray(img, dtype=np.float32)[None, ...]  # [1, size, size, 3]
