"""Score folders of images with the DiabStep model and report result zones.

Usage (from server/):
    python -m scripts.evaluate DIR [DIR ...] [--csv out.csv] [--stability N]

Each DIR is reported separately, so keep one kind of image per folder
(e.g. data/eval/fuseg_test, data/eval/healthy_feet, data/eval/hands).
Images use the same preprocessing as the API (center square crop, 224x224).

--stability N re-scores every image under N small phone-like changes
(crop/zoom, rotation, brightness, JPEG quality) and reports how often the
result zone differs from the unchanged image.

--tta scores every image (and every variation) as the mean of 8 views
(flips, rotation, 90% crop) instead of a single center square.
--limit K scores a fixed random sample of K images per folder.
"""

import argparse
import csv
import io
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance

from app.config import Thresholds, load_thresholds
from app.model import Classifier
from app.preprocess import InvalidImage, center_square, load_image, tta_views

EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
BATCH = 32


@dataclass
class Row:
    path: Path
    p: float
    zone: str
    p_std: float | None = None
    flips: float | None = None


@dataclass
class Report:
    name: str
    rows: list[Row] = field(default_factory=list)
    skipped: int = 0


def list_images(folder: Path) -> list[Path]:
    return sorted(p for p in folder.rglob("*") if p.suffix.lower() in EXTS and p.is_file())


def to_input(img: Image.Image, size: int) -> np.ndarray:
    return np.asarray(center_square(img).resize((size, size), Image.BILINEAR), dtype=np.float32)


def perturb(img: Image.Image, rng: np.random.Generator) -> Image.Image:
    """One random phone-like variation: framing, tilt, light, compression."""
    w, h = img.size
    scale = rng.uniform(0.8, 1.0)
    cw, ch = int(w * scale), int(h * scale)
    x0, y0 = int(rng.integers(0, w - cw + 1)), int(rng.integers(0, h - ch + 1))
    out = img.crop((x0, y0, x0 + cw, y0 + ch))
    out = out.rotate(rng.uniform(-10, 10), resample=Image.BILINEAR, expand=False)
    out = ImageEnhance.Brightness(out).enhance(rng.uniform(0.8, 1.2))
    out = ImageEnhance.Contrast(out).enhance(rng.uniform(0.85, 1.15))
    buf = io.BytesIO()
    out.save(buf, "JPEG", quality=int(rng.integers(60, 95)))
    return Image.open(io.BytesIO(buf.getvalue())).convert("RGB")


def predict_all(clf: Classifier, arrays: list[np.ndarray]) -> np.ndarray:
    out = [clf.predict(np.stack(arrays[i : i + BATCH])) for i in range(0, len(arrays), BATCH)]
    return np.concatenate(out) if out else np.zeros((0, 1), dtype=np.float32)


def score(clf: Classifier, images: list[Image.Image], size: int, tta: bool) -> np.ndarray:
    """Raw model output per image, [N, K]; with tta, the mean over its 8 views."""
    if not tta:
        return predict_all(clf, [to_input(im, size) for im in images])
    views = [v for im in images for v in tta_views(im, size)]
    out = predict_all(clf, views)
    return out.reshape(len(images), -1, out.shape[-1]).mean(axis=1)


def evaluate_folder(
    folder: Path, clf: Classifier, t: Thresholds, stability: int, seed: int, tta: bool = False, limit: int = 0
) -> Report:
    report = Report(folder.name)
    rng = np.random.default_rng(seed)
    paths = list_images(folder)
    if limit and len(paths) > limit:
        pick = np.random.default_rng(seed).choice(len(paths), size=limit, replace=False)
        paths = [paths[i] for i in sorted(pick)]
    for i, path in enumerate(paths, 1):
        if i % 100 == 0 or i == len(paths):
            print(f"  {folder.name}: {i}/{len(paths)}", file=sys.stderr, flush=True)
        try:
            img = load_image(path.read_bytes())
        except InvalidImage:
            report.skipped += 1
            continue
        ps = score(clf, [img] + [perturb(img, rng) for _ in range(stability)], t.img_size, tta)
        decided = [t.decide(o) for o in ps]  # (result, ulcer score) per variant
        zone, p0 = decided[0]
        row = Row(path, p0, zone)
        if stability:
            variants = decided[1:]
            row.p_std = float(np.std([q for _, q in variants]))
            row.flips = float(np.mean([z != zone for z, _ in variants]))
        report.rows.append(row)
    return report


def format_table(reports: list[Report], stability: int, keys: tuple[str, ...]) -> str:
    head = ["folder", "n", *keys, "median p"]
    if stability:
        head += ["flip rate", "mean p std"]
    lines = [" | ".join(head), " | ".join("---" for _ in head)]
    for r in reports:
        n = len(r.rows)
        if n == 0:
            lines.append(" | ".join([r.name, "0", *["-"] * (len(head) - 2)]))
            continue
        zones = [sum(row.zone == k for row in r.rows) for k in keys]
        cells = [r.name, str(n), *[f"{z} ({z / n:.0%})" for z in zones], f"{np.median([x.p for x in r.rows]):.3f}"]
        if stability:
            cells += [f"{np.mean([x.flips for x in r.rows]):.1%}", f"{np.mean([x.p_std for x in r.rows]):.3f}"]
        lines.append(" | ".join(cells))
    skipped = sum(r.skipped for r in reports)
    if skipped:
        lines.append(f"\nskipped {skipped} unreadable file(s)")
    return "\n".join(lines)


def write_csv(path: Path, reports: list[Report]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["folder", "file", "p", "zone", "p_std", "flip_rate"])
        for r in reports:
            for row in r.rows:
                w.writerow([r.name, str(row.path), f"{row.p:.5f}", row.zone,
                            "" if row.p_std is None else f"{row.p_std:.5f}",
                            "" if row.flips is None else f"{row.flips:.3f}"])


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("folders", nargs="+", type=Path)
    ap.add_argument("--model-dir", type=Path, default=Path(__file__).resolve().parent.parent / "models")
    ap.add_argument("--csv", type=Path, help="write one row per image")
    ap.add_argument("--stability", type=int, default=0, metavar="N", help="re-score each image under N variations")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--tta", action="store_true", help="average 8 views per image")
    ap.add_argument("--limit", type=int, default=0, metavar="K", help="random sample of K images per folder")
    args = ap.parse_args(argv)

    t = load_thresholds(args.model_dir / "thresholds.json")
    clf = Classifier(args.model_dir / "diabstep_model.onnx")
    for folder in args.folders:
        if not folder.is_dir():
            ap.error(f"not a folder: {folder}")

    reports = [evaluate_folder(f, clf, t, args.stability, args.seed, args.tta, args.limit) for f in args.folders]
    print(f"thresholds: t_low={t.t_low} t_high={t.t_high} | tta={'on' if args.tta else 'off'}\n")
    print(format_table(reports, args.stability, t.results))
    if args.csv:
        write_csv(args.csv, reports)
        print(f"\nper-image results: {args.csv}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
