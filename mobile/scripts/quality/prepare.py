"""Make quality-check samples the way the app sees them.

For every image in each input folder: center square crop, resize to 768 and
save as JPEG 90 (what `cropToSquare` uploads), then shrink to 224 and save as
PNG (what the quality check measures). With --degrade it also writes blurred,
dark and washed-out copies, made at the 768 stage, so the limits can be
checked against photos that should fail.

    python prepare.py OUT name=folder [name=folder ...] [--limit N] [--degrade]

Output: OUT/<name>/<file>.png and, with --degrade, OUT/<name>@<variant>/<file>.png.
"""

import argparse
import io
import random
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

APP_SIZE = 768
CHECK_SIZE = 224
EXTS = {".jpg", ".jpeg", ".png", ".webp"}

VARIANTS = {
    "blur3": lambda im: im.filter(ImageFilter.GaussianBlur(3)),
    "blur6": lambda im: im.filter(ImageFilter.GaussianBlur(6)),
    "blur10": lambda im: im.filter(ImageFilter.GaussianBlur(10)),
    "dark25": lambda im: im.point(lambda v: v * 0.25),
    "dark12": lambda im: im.point(lambda v: v * 0.12),
    "washed": lambda im: im.point(lambda v: min(255, 150 + v * 0.45)),
}


def app_square(path: Path) -> Image.Image:
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    side = min(im.size)
    left, top = (im.width - side) // 2, (im.height - side) // 2
    im = im.crop((left, top, left + side, top + side)).resize((APP_SIZE, APP_SIZE), Image.BILINEAR)
    return im


def jpeg_round_trip(im: Image.Image) -> Image.Image:
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=90)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("out", type=Path)
    ap.add_argument("folders", nargs="+", help="name=folder")
    ap.add_argument("--limit", type=int, default=0, help="random sample per folder (0 = all)")
    ap.add_argument("--degrade", action="store_true")
    args = ap.parse_args()

    rng = random.Random(0)
    for spec in args.folders:
        name, _, folder = spec.partition("=")
        files = sorted(p for p in Path(folder).rglob("*") if p.suffix.lower() in EXTS)
        if args.limit and len(files) > args.limit:
            files = sorted(rng.sample(files, args.limit))
        for path in files:
            try:
                square = app_square(path)
            except Exception as e:  # noqa: BLE001 - skip unreadable files
                print(f"skip {path}: {e}", file=sys.stderr)
                continue
            versions = {name: square}
            if args.degrade:
                versions |= {f"{name}@{v}": f(square) for v, f in VARIANTS.items()}
            for vname, im in versions.items():
                small = jpeg_round_trip(im).resize((CHECK_SIZE, CHECK_SIZE), Image.BILINEAR)
                dest = args.out / vname / f"{path.stem}.png"
                dest.parent.mkdir(parents=True, exist_ok=True)
                small.save(dest)
        print(f"{name}: {len(files)} images", file=sys.stderr)


if __name__ == "__main__":
    main()
