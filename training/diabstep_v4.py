# %% [markdown]
# # DiabStep AI: النسخة الرابعة من النموذج (v4)
#
# **الجديد:**
#
# | # | التحسين | الفائدة |
# |---|---|---|
# | 1 | ثلاث فئات: قرحة / جلد قدم سليم / **صورة غير مناسبة** | التطبيق يطلب إعادة التصوير بدل نتيجة عشوائية لصورة يد أو أرضية |
# | 2 | بيانات أكثر بكثير: صور جوال لأقدام سليمة، جروح من عيادة أخرى، أيدي، صور عامة | نتائج أثبت على صور الجوال الحقيقية |
# | 3 | إزالة الصور المكررة بين المصادر، وتقسيم حسب الشخص/الصورة الأصلية | أرقام تقييم صادقة بدون تسرّب |
# | 4 | مقارنة أكثر من حجم نموذج (EfficientNetB0 و EfficientNetV2) | نختار الأدق بالأرقام |
# | 5 | تقييم على مصادر لم يرها النموذج أبداً | نعرف أداءه الحقيقي |
#
# **التشغيل على Kaggle (الأفضل):**
# 1. Settings ← Accelerator ← **GPU T4 x2** (أو P100)، و Settings ← **Internet: On**.
#    ومن اللوحة اليمين: **Add Input ← Datasets** وابحث عن `laithjj/diabetic-foot-ulcer-dfu` واضغط **+**.
# 2. اضبط `MODE` في الخلية التالية: أولاً `"compare"` لمقارنة الأحجام، ثم `"final"` مع `ARCH` الفائز.
# 3. **Save Version ← Save & Run All (Commit)**. يشتغل في الخلفية ولا تحتاج تخلي الصفحة مفتوحة.
# 4. بعد ما يخلص: افتح الـ Version ← **Output** ونزّل الملفات.
#
# **على Colab:** Runtime ← Change runtime type ← **T4 GPU** ← Run all، ووافق على ربط Google Drive.
# النتائج تنحفظ في مجلد `diabstep_v4` في Drive بعد كل خطوة. إذا انقطعت الجلسة، شغّل Run all من جديد،
# ويكمل من حيث وقف بدل ما يبدأ من الصفر.

# %%
import os

# "compare": train each architecture on one fixed split and report which is best (~3-6 h on T4).
# "final":   5-fold CV for ARCH, thresholds, final model on all data, ONNX export (~3-8 h).
MODE = os.environ.get("DIABSTEP_MODE", "final")
ARCH = os.environ.get("DIABSTEP_ARCH", "b0")  # used in "final": "b0" | "v2b0" | "v2b2" | "v2s". b0 won the compare run (#11).
COMPARE_ARCHS = ["b0", "v2b0", "v2b2", "v2s"]
FOLDS = int(os.environ.get("DIABSTEP_FOLDS", "3"))  # 3 folds + final model fit in one 12 h Kaggle session

# Smoke test: tiny subset, 1 epoch, CPU is fine. Used to check the notebook runs end to end.
SMOKE = os.environ.get("DIABSTEP_SMOKE") == "1"
SEED = 42

# %% [markdown]
# ## 1) الإعداد

# %%
import glob
import io
import json
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ON_KAGGLE = os.path.exists("/kaggle/working")
ON_COLAB = "google.colab" in sys.modules or os.path.exists("/content")
WORK = Path(os.environ.get("DIABSTEP_WORK", "/kaggle/working" if ON_KAGGLE else "/content" if ON_COLAB else "./work"))
# On Kaggle, keep raw downloads out of /kaggle/working so the Output tab only has results.
DATA = Path(os.environ.get("DIABSTEP_DATA", "/tmp/diabstep_data" if ON_KAGGLE else WORK / "data"))
OUT = WORK / "output"
if ON_COLAB and not ON_KAGGLE and "DIABSTEP_WORK" not in os.environ:
    # Colab sessions can drop: keep outputs and progress on Google Drive so a rerun resumes.
    try:
        from google.colab import drive

        drive.mount("/content/drive")
        OUT = Path("/content/drive/MyDrive/diabstep_v4")
    except Exception as e:  # noqa: BLE001
        print(f"Google Drive not mounted, outputs stay in {OUT}: {e}")
for d in (DATA, OUT):
    d.mkdir(parents=True, exist_ok=True)


def pip_install(*pkgs):
    if ON_KAGGLE or ON_COLAB:
        subprocess.run([sys.executable, "-m", "pip", "-q", "install", *pkgs], check=True)


pip_install("kagglehub", "gdown", "tf2onnx", "onnxruntime")

import numpy as np
import tensorflow as tf
import keras
from PIL import Image, ImageFile, ImageOps

ImageFile.LOAD_TRUNCATED_IMAGES = True
Image.MAX_IMAGE_PIXELS = 80_000_000

rng = np.random.default_rng(SEED)
keras.utils.set_random_seed(SEED)
GPUS = tf.config.list_physical_devices("GPU")
print(f"TensorFlow {tf.__version__} | Keras {keras.__version__} | GPUs: {len(GPUS)} | mode={MODE} smoke={SMOKE}")
print(f"work dir: {WORK}")

if GPUS:
    cc = tf.config.experimental.get_device_details(GPUS[0]).get("compute_capability", (0, 0))
    if cc[0] >= 7:  # T4 and newer have tensor cores
        keras.mixed_precision.set_global_policy("mixed_float16")
        print("mixed precision on")

CLASSES = ["ulcer", "healthy", "unsupported"]
ULCER, HEALTHY, UNSUP = 0, 1, 2
STORE = 224 if SMOKE else 300  # images are kept in memory at this size, then resized per architecture
LIMIT = 40 if SMOKE else None  # max images per source in smoke mode

# %% [markdown]
# ## 2) تنزيل البيانات
#
# كل مصدر يُنزَّل مرة واحدة. المصادر وتراخيصها موثقة في `docs/research/evaluation-datasets.md` في الريبو.
# بعض البيانات رخصتها غير تجارية (CC BY-NC)، فالنموذج للاستخدام غير التجاري فقط.

# %%
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def fetch(url: str, dest: Path, ua: bool = False) -> Path:
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": UA} if ua else {})
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f, length=1 << 20)
    tmp.rename(dest)
    return dest


def unzip(zip_path: Path, dest: Path, members_prefix: tuple[str, ...] = ()) -> Path:
    marker = dest / ".done"
    if marker.exists():
        return dest
    with zipfile.ZipFile(zip_path) as z:
        for m in z.namelist():
            if "__MACOSX" in m or (members_prefix and not m.startswith(members_prefix)):
                continue
            z.extract(m, dest)
    marker.touch()
    return dest


def sparse_clone(repo: str, dest: Path, paths: list[str], branch: str | None = None) -> Path:
    if (dest / ".git").exists():
        return dest
    cmd = ["git", "clone", "-q", "--depth", "1", "--filter=blob:none", "--sparse"]
    if branch:
        cmd += ["-b", branch]
    subprocess.run(cmd + [f"https://github.com/{repo}.git", str(dest)], check=True)
    subprocess.run(["git", "-C", str(dest), "sparse-checkout", "set", *paths], check=True)
    return dest


SOURCES_OK: dict[str, bool] = {}


def get(name: str, fn, required: bool = True):
    """Run a download step; in smoke mode or for optional sources, keep going on failure."""
    t0 = time.time()
    try:
        out = fn()
        SOURCES_OK[name] = True
        print(f"  ok   {name} ({time.time() - t0:.0f}s)")
        return out
    except Exception as e:  # noqa: BLE001
        SOURCES_OK[name] = False
        print(f"  FAIL {name}: {e}")
        if required and not SMOKE:
            raise
        return None


print("Downloading…")
import kagglehub


def get_kaggle_dfu() -> Path:
    # On Kaggle, background runs ("Save & Run All") cannot attach datasets through kagglehub.
    # Attach it in the editor instead: Add Input → Datasets → "laithjj/diabetic-foot-ulcer-dfu".
    if ON_KAGGLE:
        found = sorted(Path("/kaggle/input").rglob("Abnormal(Ulcer)"))
        found = [p.parent.parent for p in found if p.parent.name == "Patches"]
        if found:
            return found[0]
        raise RuntimeError(
            "Kaggle DFU dataset is not attached. In the notebook editor: Add Input → Datasets → search "
            "'laithjj/diabetic-foot-ulcer-dfu' → Add, then Save Version again.")
    return Path(kagglehub.dataset_download("laithjj/diabetic-foot-ulcer-dfu")) / "DFU"


kaggle_dir = get("kaggle_dfu", get_kaggle_dfu)
fuseg_dir = get("fuseg", lambda: sparse_clone(
    "uwm-bigdata/wound-segmentation", DATA / "fuseg",
    ["data/Foot Ulcer Segmentation Challenge/train", "data/Foot Ulcer Segmentation Challenge/validation",
     "data/Foot Ulcer Segmentation Challenge/test", "data/Medetec_foot_ulcer_224"]))
AZH_URL = "https://raw.githubusercontent.com/uwm-bigdata/wound-classification-using-images-and-locations/main/dataset/"
azh_dir = get("azh", lambda: [unzip(fetch(AZH_URL + f"{s}.zip", DATA / f"azh_{s}.zip"), DATA / "azh") for s in ("Train", "Test")][0])
dfut_dir = get("dfutissue", lambda: sparse_clone("uwm-bigdata/DFUTissueSegNet", DATA / "dfutissue",
                                                 ["DFUTissue/Labeled/Original/Images", "DFUTissue/Unlabeled"]))
MENDELEY = "https://data.mendeley.com/public-files/datasets/hsj38fwnvr/files/3ceb3eae-289b-4b01-8950-b6a6e5131179/file_downloaded"
mendeley_dir = get("mendeley", lambda: unzip(fetch(MENDELEY, DATA / "mendeley.zip", ua=True), DATA / "mendeley",
                                             ("Nomal/", "wound_main/")))
SCIN = "https://storage.googleapis.com/dx-scin-public-data/"
scin_csv = get("scin_meta", lambda: (fetch(SCIN + "dataset/scin_cases.csv", DATA / "scin" / "scin_cases.csv"),
                                     fetch(SCIN + "dataset/scin_labels.csv", DATA / "scin" / "scin_labels.csv")))


def get_hands():
    import gdown
    z = DATA / "11k_hands.zip"
    if not z.exists():
        gdown.download(id="1KcMYcNJgtK1zZvfl_9sTqnyBUTri2aP2", output=str(z), quiet=True)
    return unzip(z, DATA / "11k_hands")


def get_coco():
    return unzip(fetch("http://images.cocodataset.org/zips/val2017.zip", DATA / "coco_val2017.zip"), DATA / "coco")


hands_dir = None if SMOKE else get("11k_hands", get_hands, required=False)
coco_dir = None if SMOKE else get("coco", get_coco, required=False)

# %% [markdown]
# ## 3) تجهيز الصور
#
# كل صورة تتحول لمربع بحجم ثابت في الذاكرة، ومعها: الفئة، والمصدر، و"مجموعة" (نفس الشخص أو نفس الصورة الأصلية).
# المجموعة تضمن إن صور نفس الشخص ما تكون في التدريب والاختبار مع بعض.
#
# - **قطع FUSeg:** مربع حول كل جرح (قرحة)، ومربعات جلد بعيدة عن الجرح (سليم)، من نفس الصور.
# - **صور Mendeley السليمة:** القدم كاملة + قطع جلد منها، عشان النموذج ما يتعلم إن "أرضية بيضاء = سليم".
# - **محجوزة للتقييم فقط:** Medetec، وجزء من صور SCIN، ومجموعة أشخاص من Mendeley.

# %%
from scipy import ndimage

EXTS = (".jpg", ".jpeg", ".png", ".bmp", ".webp")


def list_imgs(folder) -> list[str]:
    if folder is None or not Path(folder).exists():
        return []
    files = sorted(str(p) for p in Path(folder).rglob("*") if p.suffix.lower() in EXTS and "__MACOSX" not in str(p))
    if LIMIT:
        files = [files[i] for i in sorted(rng.choice(len(files), min(LIMIT, len(files)), replace=False))] if files else []
    return files


def square(img: Image.Image) -> Image.Image:
    w, h = img.size
    s = min(w, h)
    return img.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))


def trim_padding(img: Image.Image) -> Image.Image:
    """FUSeg test images are zero-padded to 512x512; cut the black border."""
    a = np.asarray(img)
    mask = a.max(axis=2) > 8
    if not mask.any():
        return img
    ys, xs = np.where(mask)
    return img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def seed_of(p) -> int:
    return zlib.crc32(str(p).encode())  # stable across runs, unlike hash()


def to_store(img: Image.Image) -> np.ndarray:
    return np.asarray(square(img).resize((STORE, STORE), Image.BILINEAR), dtype=np.uint8)


def open_rgb(path) -> Image.Image:
    return ImageOps.exif_transpose(Image.open(path)).convert("RGB")


def skin_fraction(rgb: np.ndarray) -> float:
    ycc = np.asarray(Image.fromarray(rgb).convert("YCbCr")).astype(int)
    y, cb, cr = ycc[..., 0], ycc[..., 1], ycc[..., 2]
    return float(((cr >= 138) & (cr <= 175) & (cb >= 80) & (cb <= 130) & (y > 50)).mean())


def skin_crops(img: Image.Image, n: int, min_side: int, r: np.random.Generator, min_skin=0.85, avoid=None):
    """Random square crops that are mostly skin and (optionally) away from a mask."""
    a = np.asarray(img)
    H, W = a.shape[:2]
    out = []
    for _ in range(n * 30):
        if len(out) >= n or min(H, W) < min_side:
            break
        s = int(r.integers(min_side, min(H, W) + 1))
        y, x = int(r.integers(0, H - s + 1)), int(r.integers(0, W - s + 1))
        if avoid is not None and avoid[y:y + s, x:x + s].any():
            continue
        crop = a[y:y + s, x:x + s]
        if skin_fraction(crop) >= min_skin:
            out.append(Image.fromarray(crop))
    return out


# Each record: image array, class, source, group key, split ("cv" or "holdout").
X: list[np.ndarray] = []
Y: list[int] = []
SRC: list[str] = []
GRP: list[str] = []
SPLIT: list[str] = []


def add(img: Image.Image, label: int, source: str, group: str, split: str = "cv"):
    X.append(to_store(img))
    Y.append(label)
    SRC.append(source)
    GRP.append(f"{source}:{group}")
    SPLIT.append(split)


def load_many(paths, worker):
    """worker(path) -> list of (img, label, source, group, split); runs in threads."""
    with ThreadPoolExecutor(max_workers=8) as ex:
        for recs in ex.map(lambda p: _safe(worker, p), paths):
            for rec in recs:
                add(*rec)


def _safe(worker, p):
    try:
        return worker(p)
    except Exception as e:  # noqa: BLE001
        print(f"    skip {p}: {e}")
        return []


t0 = time.time()

# --- Kaggle DFU patches (training data of v3) ---
if kaggle_dir:
    load_many(list_imgs(kaggle_dir / "Patches" / "Abnormal(Ulcer)"),
              lambda p: [(open_rgb(p), ULCER, "kaggle", Path(p).stem, "cv")])
    load_many(list_imgs(kaggle_dir / "Patches" / "Normal(Healthy skin)"),
              lambda p: [(open_rgb(p), HEALTHY, "kaggle", Path(p).stem, "cv")])

# --- FUSeg train/validation: crops around wounds + wound-free skin from the same photos ---
FU = Path(fuseg_dir) / "data" / "Foot Ulcer Segmentation Challenge" if fuseg_dir else None


def fuseg_worker(p):
    r = np.random.default_rng(seed_of(p))
    img = open_rgb(p)
    mask = np.asarray(Image.open(p.replace("/images/", "/labels/")).convert("L")) > 127
    H, W = mask.shape
    stem = Path(p).stem
    recs = []
    comps, _ = ndimage.label(mask)
    objs = sorted(ndimage.find_objects(comps), key=lambda s: -(s[0].stop - s[0].start) * (s[1].stop - s[1].start))
    for sl in objs[:3]:
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        if (y1 - y0) * (x1 - x0) < 150:
            continue
        for scale in (1.6, 2.6):  # tight crop and a wider "phone framing" crop
            side = int(np.clip(max(y1 - y0, x1 - x0) * scale, 96, min(H, W)))
            cy, cx = (y0 + y1) // 2, (x0 + x1) // 2
            ty = int(np.clip(cy - side // 2, 0, H - side))
            tx = int(np.clip(cx - side // 2, 0, W - side))
            recs.append((img.crop((tx, ty, tx + side, ty + side)), ULCER, "fuseg", stem, "cv"))
    near = ndimage.binary_dilation(mask, iterations=20)
    for c in skin_crops(img, 2, 96, r, avoid=near):
        recs.append((c, HEALTHY, "fuseg", stem, "cv"))
    return recs


if FU:
    for split in ("train", "validation"):
        load_many([p for p in list_imgs(FU / split / "images")], fuseg_worker)
    # Test split has no masks; every image contains a wound. Use the whole (unpadded) photo.
    load_many(list_imgs(FU / "test" / "images"),
              lambda p: [(trim_padding(open_rgb(p)), ULCER, "fuseg_test", Path(p).stem, "cv")])

# --- AZH wound classification crops (same clinic as FUSeg; duplicates are merged later) ---
if azh_dir:
    for split in ("Train", "Test"):
        base = Path(azh_dir) / split
        load_many(list_imgs(base / "D"), lambda p: [(open_rgb(p), ULCER, "azh", Path(p).stem, "cv")])
        load_many(list_imgs(base / "N"), lambda p: [(open_rgb(p), HEALTHY, "azh", Path(p).stem, "cv")])
        load_many(list_imgs(base / "BG"), lambda p: [(open_rgb(p), UNSUP, "azh_bg", Path(p).stem, "cv")])

# --- DFUTissue: diabetic foot ulcer photos (AZH clinic) ---
if dfut_dir:
    load_many(list_imgs(Path(dfut_dir) / "DFUTissue" / "Labeled" / "Original" / "Images")
              + list_imgs(Path(dfut_dir) / "DFUTissue" / "Unlabeled"),
              lambda p: [(open_rgb(p), ULCER, "dfutissue", Path(p).stem, "cv")])

# --- Mendeley (BUBT): healthy feet by phone + wounds from another clinic (Woundtech) ---
if mendeley_dir:
    def mendeley_healthy(p):
        r = np.random.default_rng(seed_of(p))
        img = open_rgb(p)
        recs = [(img, HEALTHY, "mendeley_healthy", Path(p).stem, "cv")]
        recs += [(c, HEALTHY, "mendeley_healthy", Path(p).stem, "cv") for c in skin_crops(img, 2, 90, r, min_skin=0.8)]
        return recs

    load_many(list_imgs(Path(mendeley_dir) / "Nomal"), mendeley_healthy)
    # Mixed wound types (diabetic, pressure, venous…). Any open wound warrants a specialist: label as ulcer.
    load_many(list_imgs(Path(mendeley_dir) / "wound_main"),
              lambda p: [(open_rgb(p), ULCER, "wseg", Path(p).stem, "cv")])

# --- SCIN (Google): consumer phone photos. Hands → unsupported (part held out); foot conditions → holdout only ---
SCIN_PICK = []
if scin_csv:
    import csv

    labels = {r["case_id"]: (r["dermatologist_skin_condition_on_label_name"] + r["weighted_skin_condition_label"]).lower()
              for r in csv.DictReader(open(scin_csv[1]))}
    bad = ("ulcer", "wound", "abrasion", "laceration", "burn")
    for r in csv.DictReader(open(scin_csv[0])):
        if any(b in labels.get(r["case_id"], "") for b in bad):
            continue
        hand = "YES" in (r["body_parts_back_of_hand"], r["body_parts_palm"])
        foot = "YES" in (r["body_parts_foot_top_or_side"], r["body_parts_foot_sole"])
        rel = r["image_1_path"]
        if not rel or hand == foot:
            continue
        held = int(r["case_id"]) % 10 < 3  # 30% of cases never used in training
        if hand:
            SCIN_PICK.append((rel, UNSUP, "scin_hands", r["case_id"], "holdout" if held else "cv"))
        else:
            # Non-ulcer foot skin from home phone photos. Training on 70% keeps the "home photo" style in the foot
            # classes too, so the model can't learn "consumer photo = unsupported" from the SCIN hands alone.
            SCIN_PICK.append((rel, HEALTHY, "scin_foot_conditions", r["case_id"], "holdout" if held else "cv"))
    if LIMIT:
        SCIN_PICK = [SCIN_PICK[i] for i in rng.choice(len(SCIN_PICK), min(2 * LIMIT, len(SCIN_PICK)), replace=False)]

    def scin_worker(rec):
        rel, label, source, case, split = rec
        local = fetch(SCIN + rel, DATA / "scin" / "images" / Path(rel).name)
        return [(open_rgb(local), label, source, case, split)]

    load_many(SCIN_PICK, scin_worker)

# --- 11k Hands and COCO → unsupported ---
if hands_dir:
    hands = list_imgs(hands_dir)
    hands = [hands[i] for i in sorted(rng.choice(len(hands), min(3000, len(hands)), replace=False))] if hands else []
    load_many(hands,
              lambda p: [(open_rgb(p), UNSUP, "11k_hands", Path(p).stem, "cv")])
if coco_dir:
    coco = list_imgs(coco_dir)
    coco = [coco[i] for i in rng.choice(len(coco), min(3000, len(coco)), replace=False)] if coco else []
    load_many(coco, lambda p: [(open_rgb(p), UNSUP, "coco", Path(p).stem, "cv")])

# --- Medetec: ulcers from a different source → holdout only ---
if FU:
    med = [p for p in list_imgs(Path(fuseg_dir) / "data" / "Medetec_foot_ulcer_224")
           if "/images/" in p and not Path(p).stem.rsplit("_", 1)[-1].isdigit()]
    load_many(med, lambda p: [(open_rgb(p), ULCER, "medetec", Path(p).stem, "holdout")])

_arr = np.empty((len(X), STORE, STORE, 3), dtype=np.uint8)  # fill in place: np.stack would need twice the RAM
for _i in range(len(X)):
    _arr[_i] = X[_i]
    X[_i] = None
X = _arr
del _arr
Y = np.array(Y)
SRC = np.array(SRC)
GRP = np.array(GRP)
SPLIT = np.array(SPLIT)
print(f"\nLoaded {len(X)} images in {time.time() - t0:.0f}s ({X.nbytes / 1e9:.1f} GB)")

# %% [markdown]
# ## 4) إزالة التكرار وتجميع الصور المتشابهة
#
# - **التكرار بين المصادر:** بعض مجموعات AZH فيها نفس صور FUSeg. نكشفها ببصمة الصورة (perceptual hash) ونخليها في مجموعة وحدة.
# - **صور نفس الشخص:** صور Mendeley و Kaggle ما فيها رقم الشخص، فنجمع المتشابه جداً بالشكل.

# %%
from sklearn.cluster import AgglomerativeClustering


def dhash(a: np.ndarray) -> np.uint64:
    g = np.asarray(Image.fromarray(a).convert("L").resize((9, 8), Image.BILINEAR), dtype=np.int16)
    bits = (g[:, 1:] > g[:, :-1]).flatten()
    return np.uint64(int("".join("1" if b else "0" for b in bits), 2))


H = np.array([dhash(a) for a in X], dtype=np.uint64)
# The hash alone matches many plain skin patches; confirm every candidate with a thumbnail comparison.
THUMB = np.stack([np.asarray(Image.fromarray(a).convert("L").resize((32, 32), Image.BILINEAR), dtype=np.float32)
                  for a in X])


def popcount(v: np.ndarray) -> np.ndarray:
    if hasattr(np, "bitwise_count"):  # NumPy >= 2
        return np.bitwise_count(v)
    return np.unpackbits(v.view(np.uint8).reshape(*v.shape, 8), axis=-1).sum(-1)



class DSU:
    def __init__(self, keys):
        self.p = {k: k for k in keys}

    def find(self, k):
        self.p.setdefault(k, k)
        while self.p[k] != k:
            self.p[k] = self.p[self.p[k]]
            k = self.p[k]
        return k

    def union(self, a, b):
        self.p[self.find(a)] = self.find(b)


dsu = DSU(set(GRP))
dup_pairs = 0
CHUNK = 2048 if hasattr(np, "bitwise_count") else 128
for i in range(0, len(H), CHUNK):
    dist = popcount(H[i:i + CHUNK, None] ^ H[None, :])
    for a, b in zip(*np.where(dist <= 4)):
        a += i
        if a < b and GRP[a] != GRP[b] and np.abs(THUMB[a] - THUMB[b]).mean() < 4.0:
            dsu.union(GRP[a], GRP[b])
            dup_pairs += 1
del THUMB
print(f"near-duplicate pairs across groups: {dup_pairs}")

# Visual clustering for sources without a person/patient id.
feat_model = keras.applications.EfficientNetB0(include_top=False, weights="imagenet", pooling="avg")


def embed(idx):
    out = []
    for i in range(0, len(idx), 128):
        batch = tf.image.resize(X[idx[i:i + 128]].astype("float32"), (224, 224))
        out.append(feat_model.predict(batch, verbose=0))
    f = np.concatenate(out)
    return f / np.linalg.norm(f, axis=1, keepdims=True)


def cluster(f, max_frac=0.03):
    max_size = max(10, int(max_frac * len(f)))
    for t in [0.2, 0.15, 0.1, 0.07, 0.05, 0.03]:
        cl = AgglomerativeClustering(n_clusters=None, distance_threshold=t, metric="cosine",
                                     linkage="complete").fit_predict(f)
        if np.bincount(cl).max() <= max_size:
            return cl
    return cl


for source in ("kaggle", "mendeley_healthy", "wseg", "11k_hands"):
    groups_here = sorted(set(GRP[SRC == source]))
    if len(groups_here) < 3:
        continue
    # one embedding per original image (crops share the group already)
    first = np.array([np.where(GRP == g)[0][0] for g in groups_here])
    cl = cluster(embed(first))
    for g, c in zip(groups_here, cl):
        dsu.union(g, f"{source}:cluster{c}")
del feat_model

G = np.array([dsu.find(g) for g in GRP])
sizes = np.unique(G, return_counts=True)[1]
print(f"{len(sizes)} independent groups; largest has {sizes.max()} images ({sizes.max() / len(G):.1%})")
assert sizes.max() <= 0.05 * len(G) or SMOKE, "one group is too large: duplicate or cluster merging went wrong"

# Hold out ~15% of Mendeley people (whole clusters) for a final check on unseen phone photos.
mh = sorted(set(G[SRC == "mendeley_healthy"]))
held = set(rng.choice(mh, size=max(1, int(0.15 * len(mh))), replace=False)) if mh else set()
SPLIT[np.isin(G, list(held)) & (SRC == "mendeley_healthy")] = "holdout"

CV = np.where(SPLIT == "cv")[0]
HOLD = np.where(SPLIT == "holdout")[0]
print("\nsource                  ulcer healthy unsupported | holdout")
for s in sorted(set(SRC)):
    m = SRC == s
    c = [int(((Y == k) & m & (SPLIT == "cv")).sum()) for k in range(3)]
    print(f"{s:22s} {c[0]:6d} {c[1]:7d} {c[2]:11d} | {int((m & (SPLIT == 'holdout')).sum())}")
print(f"{'TOTAL cv':22s} {sum(Y[CV] == 0):6d} {sum(Y[CV] == 1):7d} {sum(Y[CV] == 2):11d} | {len(HOLD)}")

# %% [markdown]
# ## 5) التعزيز: صور تشبه صور الجوال
#
# أثناء التدريب كل صورة تتغير عشوائياً: ألوان، ضغط JPEG، ضبابية، تشويش، إضاءة، ميلان، تقريب **وتبعيد**
# (عشان يتعوّد على صور فيها خلفية)، وقلب.

# %%
AUTO = tf.data.AUTOTUNE
ARCHS = {
    "b0": (keras.applications.EfficientNetB0, 224),
    "v2b0": (keras.applications.EfficientNetV2B0, 224),
    "v2b2": (keras.applications.EfficientNetV2B2, 260),
    "v2s": (keras.applications.EfficientNetV2S, 300),
}


def phone_aug(img):
    x = tf.cast(img, tf.float32) / 255.0
    x = tf.image.random_hue(x, 0.03)
    x = tf.image.random_saturation(x, 0.7, 1.3)
    x = tf.clip_by_value(x, 0.0, 1.0)
    x = tf.image.random_jpeg_quality(x, 35, 95)
    x = tf.reshape(x, (STORE, STORE, 3)) * 255.0

    def blur(t):
        sigma = tf.random.uniform([], 0.6, 2.0)
        rr = tf.range(-3, 4, dtype=tf.float32)
        k = tf.exp(-(rr**2) / (2 * sigma**2))
        k = k / tf.reduce_sum(k)
        k2 = tf.tile(tf.tensordot(k, k, axes=0)[:, :, None, None], [1, 1, 3, 1])
        return tf.nn.depthwise_conv2d(t[None], k2, [1, 1, 1, 1], "SAME")[0]

    x = tf.cond(tf.random.uniform([]) < 0.3, lambda: blur(x), lambda: x)
    x = x + tf.random.normal(tf.shape(x), stddev=tf.random.uniform([], 0.0, 8.0))
    return tf.clip_by_value(x, 0.0, 255.0)


def geo_aug(size):
    return keras.Sequential([
        keras.layers.RandomFlip("horizontal_and_vertical"),
        keras.layers.RandomRotation(0.15, fill_mode="reflect"),
        keras.layers.RandomZoom((-0.2, 0.3), fill_mode="reflect"),  # negative = zoom in, positive = zoom out
        keras.layers.RandomTranslation(0.1, 0.1, fill_mode="reflect"),
        keras.layers.RandomBrightness(0.25, value_range=(0, 255)),
        keras.layers.RandomContrast(0.25),
        keras.layers.Resizing(size, size),
    ])


def make_ds(idx, size, training, batch=32):
    ds = tf.data.Dataset.from_tensor_slices((idx,))
    if training:
        ds = ds.shuffle(len(idx), seed=SEED, reshuffle_each_iteration=True)
    ds = ds.map(lambda i: tf.numpy_function(lambda j: (X[j], Y[j].astype(np.int32)), [i], (tf.uint8, tf.int32)),
                num_parallel_calls=AUTO)
    ds = ds.map(lambda x, y: (tf.ensure_shape(x, (STORE, STORE, 3)), tf.ensure_shape(y, ())), num_parallel_calls=AUTO)
    if training:
        ds = ds.map(lambda x, y: (phone_aug(x), y), num_parallel_calls=AUTO)
    else:
        ds = ds.map(lambda x, y: (tf.image.resize(tf.cast(x, tf.float32), (size, size)), y), num_parallel_calls=AUTO)
    ds = ds.batch(batch)
    if training:
        aug = geo_aug(size)
        ds = ds.map(lambda x, y: (tf.clip_by_value(aug(x, training=True), 0.0, 255.0), y), num_parallel_calls=AUTO)
    return ds.map(lambda x, y: (x, tf.one_hot(y, 3))).prefetch(AUTO)


# %% [markdown]
# ## 6) بناء النموذج وتدريبه
#
# التعلم بالنقل من ImageNet: نتدرب أولاً على الطبقة الأخيرة فقط، ثم نفك تجميد آخر جزء من الشبكة بمعدل تعلم صغير.
# الفئات غير متوازنة، فنعطي كل فئة وزناً عكس حجمها.

# %%
EPOCHS_HEAD, EPOCHS_FINE = (1, 1) if SMOKE else (6, 15)


def build(arch):
    fn, size = ARCHS[arch]
    base = fn(include_top=False, weights="imagenet", input_shape=(size, size, 3))  # has its own 0-255 preprocessing
    base.trainable = False
    inp = keras.Input((size, size, 3))
    x = base(inp, training=False)
    x = keras.layers.GlobalAveragePooling2D()(x)
    x = keras.layers.Dropout(0.3)(x)
    out = keras.layers.Dense(3, activation="softmax", dtype="float32")(x)
    return keras.Model(inp, out), base, size


def class_weights(idx):
    counts = np.bincount(Y[idx], minlength=3).astype(float)
    w = counts.sum() / (3 * np.maximum(counts, 1))
    return {k: float(w[k]) for k in range(3)}


def train(arch, tr, va, verbose=2):
    keras.backend.clear_session()
    model, base, size = build(arch)
    tr_ds, va_ds = make_ds(tr, size, True), make_ds(va, size, False)
    cw = class_weights(tr)
    loss = keras.losses.CategoricalCrossentropy(label_smoothing=0.05)
    cb = [keras.callbacks.EarlyStopping(monitor="val_loss", patience=4, restore_best_weights=True)]

    model.compile(optimizer=keras.optimizers.Adam(1e-3), loss=loss, metrics=["accuracy"])
    model.fit(tr_ds, validation_data=va_ds, epochs=EPOCHS_HEAD, class_weight=cw, callbacks=cb, verbose=verbose)

    base.trainable = True
    n_freeze = int(len(base.layers) * 0.6)  # fine-tune the top 40% of the backbone
    for layer in base.layers[:n_freeze]:
        layer.trainable = False
    for layer in base.layers:
        if isinstance(layer, keras.layers.BatchNormalization):
            layer.trainable = False
    steps = max(1, EPOCHS_FINE * int(np.ceil(len(tr) / 32)))
    lr = keras.optimizers.schedules.CosineDecay(3e-5, steps, alpha=0.05)
    model.compile(optimizer=keras.optimizers.Adam(lr), loss=loss, metrics=["accuracy"])
    model.fit(tr_ds, validation_data=va_ds, epochs=EPOCHS_FINE, class_weight=cw, callbacks=cb, verbose=verbose)
    return model, size


def predict(model, idx, size):
    return model.predict(make_ds(idx, size, False, batch=64), verbose=0)


# %% [markdown]
# ## 7) قاعدة القرار والمقاييس
#
# 1. إذا احتمال "غير مناسبة" ≥ `t_unsupported` ← اطلب إعادة التصوير.
# 2. وإلا نحسب q = احتمال القرحة ÷ (القرحة + السليم)، ونطبق حدّين:
#    - q < `t_low` ← لا مؤشرات ظاهرة. نختاره بحيث لا تقع فيه أكثر من 1% من القرح.
#    - q ≥ `t_high` ← يستدعي الانتباه. نختاره بحيث لا يقع فيه أكثر من 1% من الجلد السليم.
#    - بينهما ← غير حاسمة.
# 3. `t_unsupported` نختاره بحيث لا يُرفض أكثر من 2% من صور القدم الحقيقية.
#
# **حدود أمان ثابتة:** النموذج يفصل بيانات البحث بشكل شبه كامل، فالحدود المحسوبة منها وحدها تطلع متطرفة
# (مثلاً t_low = t_high = 0.88 وتختفي منطقة "غير حاسمة"). صور المستخدمين الحقيقية أصعب، فنضمن دائماً:
# "لا مؤشرات" فقط إذا q < 0.25، و"يستدعي الانتباه" فقط إذا q ≥ 0.75، والرفض فقط إذا احتمال "غير مناسبة" ≥ 0.5.
# الحدود المحسوبة تقدر تكون أشد من هذي، لكن ما تكون أخف.

# %%
from sklearn.metrics import roc_auc_score

MAX_FOOT_REJECTED, MIN_SENS, MIN_SPEC = 0.02, 0.99, 0.99
# Safety limits (see above): data-driven thresholds may be stricter, never looser.
T_LOW_MAX, T_HIGH_MIN, T_UNSUP_MIN = 0.25, 0.75, 0.5


def ulcer_score(P):
    return P[:, ULCER] / np.maximum(P[:, ULCER] + P[:, HEALTHY], 1e-7)


def pick_thresholds(y, P):
    ts = np.round(np.arange(0.01, 1.0, 0.01), 2)
    foot = y != UNSUP
    pu = P[:, UNSUP]
    # smallest threshold that rejects at most MAX_FOOT_REJECTED of real foot photos
    t_unsup = float(min([t for t in ts if (pu[foot] >= t).mean() <= MAX_FOOT_REJECTED], default=0.99))
    keep = pu < max(t_unsup, T_UNSUP_MIN)
    q = ulcer_score(P)
    qu, qh = q[keep & (y == ULCER)], q[keep & (y == HEALTHY)]
    lows = [t for t in ts if len(qu) == 0 or (qu >= t).mean() >= MIN_SENS]
    highs = [t for t in ts if len(qh) == 0 or (qh < t).mean() >= MIN_SPEC]
    t_low = float(max(lows)) if lows else 0.01
    t_high = float(min(highs)) if highs else 0.99
    t_low = min(t_low, T_LOW_MAX)
    t_high = max(t_high, T_HIGH_MIN, t_low)
    return {"t_unsupported": max(t_unsup, T_UNSUP_MIN), "t_low": t_low, "t_high": t_high,
            "data_driven": {"t_unsupported": t_unsup, "t_low": float(max(lows)) if lows else 0.01,
                            "t_high": float(min(highs)) if highs else 0.99}}


def zones(P, th):
    q = ulcer_score(P)
    z = np.where(q < th["t_low"], "no_signs", np.where(q >= th["t_high"], "attention", "inconclusive"))
    return np.where(P[:, UNSUP] >= th["t_unsupported"], "unsupported", z)


def report(y, P, src, th, title):
    z = zones(P, th)
    rows = []
    print(f"\n=== {title} ===")
    print(f"{'source':22s} {'true':11s} {'n':>5s} | {'no_signs':>9s} {'inconcl.':>9s} {'attention':>9s} {'unsupp.':>9s}")
    for s in sorted(set(src)):
        for k in range(3):
            m = (src == s) & (y == k)
            if not m.any():
                continue
            frac = {name: float((z[m] == name).mean()) for name in ("no_signs", "inconclusive", "attention", "unsupported")}
            rows.append({"source": s, "true": CLASSES[k], "n": int(m.sum()), **frac})
            print(f"{s:22s} {CLASSES[k]:11s} {int(m.sum()):5d} | " + " ".join(f"{frac[n]:9.1%}" for n in frac))
    foot = y != UNSUP
    summary = {
        "ulcer_in_no_signs": float((z[y == ULCER] == "no_signs").mean()) if (y == ULCER).any() else None,
        "healthy_in_attention": float((z[y == HEALTHY] == "attention").mean()) if (y == HEALTHY).any() else None,
        "healthy_inconclusive": float((z[y == HEALTHY] == "inconclusive").mean()) if (y == HEALTHY).any() else None,
        "foot_rejected": float((z[foot] == "unsupported").mean()) if foot.any() else None,
        "unsupported_caught": float((z[y == UNSUP] == "unsupported").mean()) if (y == UNSUP).any() else None,
    }
    m = foot & (P[:, UNSUP] < th["t_unsupported"])
    if len(set(y[m])) == 2:
        summary["auc_ulcer_vs_healthy"] = float(roc_auc_score(y[m] == ULCER, ulcer_score(P[m])))
    print("summary:", {k: (round(v, 4) if isinstance(v, float) else v) for k, v in summary.items()})
    return {"rows": rows, "summary": summary}


# %% [markdown]
# ## 8) التشغيل
#
# - **compare:** تقسيم ثابت واحد (تدريب / تحقق / اختبار حسب المجموعات) لكل حجم، ونقارن على الاختبار.
# - **final:** تحقق متقاطع 5-Fold للحجم المختار ← الحدود من نتائج الصور اللي ما شافها كل نموذج ← نموذج نهائي على كل البيانات ← ONNX.

# %%
from sklearn.model_selection import StratifiedGroupKFold


def group_split(idx, n_splits, seed):
    sg = StratifiedGroupKFold(n_splits=n_splits, shuffle=True, random_state=seed)
    return list(sg.split(idx, Y[idx], G[idx]))


results = {"mode": MODE, "smoke": SMOKE, "counts": {s: int((SRC == s).sum()) for s in sorted(set(SRC))}}
# Progress files are only reused when the data is the same as in the earlier run.
FINGERPRINT = f"{zlib.crc32(json.dumps(results['counts'], sort_keys=True).encode())}-{len(CV)}-{len(HOLD)}-{int(SMOKE)}"
print(f"data fingerprint: {FINGERPRINT} | outputs: {OUT}")


def load_progress(name):
    f = OUT / name
    if f.exists():
        data = json.loads(f.read_text(encoding="utf-8"))
        if data.get("fingerprint") == FINGERPRINT:
            return data
        print(f"ignoring {name}: it is from a run with different data")
    return {"fingerprint": FINGERPRINT}


def save_progress(name, data):
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2, default=float), encoding="utf-8")


if MODE == "compare":
    a, b = group_split(CV, 7 if not SMOKE else 2, SEED)[0]  # ~1/7 test
    trval, test = CV[a], CV[b]
    c, d = group_split(trval, 6 if not SMOKE else 2, SEED + 1)[0]
    tr, va = trval[c], trval[d]
    print(f"train={len(tr)} val={len(va)} test={len(test)}")
    progress = load_progress("progress_compare.json")
    results["archs"] = progress.setdefault("archs", {})
    for arch in (COMPARE_ARCHS[:1] if SMOKE else COMPARE_ARCHS):
        if arch in results["archs"]:
            print(f"\n##### {arch}: already done in an earlier run, skipping #####")
            continue
        t_arch = time.time()
        print(f"\n##### {arch} #####")
        model, size = train(arch, tr, va)
        Pva, Pte = predict(model, va, size), predict(model, test, size)
        th = pick_thresholds(Y[va], Pva)  # thresholds from validation, judged on test
        rep = report(Y[test], Pte, SRC[test], th, f"{arch} on test (thresholds from validation)")
        hold = report(Y[HOLD], predict(model, HOLD, size), SRC[HOLD], th, f"{arch} on held-out sources")
        results["archs"][arch] = {"thresholds": th, "test": rep, "holdout": hold, "minutes": (time.time() - t_arch) / 60}
        save_progress("progress_compare.json", progress)
        print(f"{arch}: {(time.time() - t_arch) / 60:.0f} min (saved)")

    def key(r):  # lower is better: missed ulcers first, then false alarms, then inconclusive healthy
        s = r["test"]["summary"]
        return (round(s["ulcer_in_no_signs"] or 0, 3), round(s["healthy_in_attention"] or 0, 3),
                s["healthy_inconclusive"] or 0)

    best = min(results["archs"], key=lambda k: key(results["archs"][k]))
    results["best"] = best
    print(f"\nBEST: {best}  → run again with MODE='final', ARCH='{best}'")

# %%
if MODE == "final":
    size = ARCHS[ARCH][1]
    oof = np.zeros((len(Y), 3), dtype=np.float32)
    n_folds = 2 if SMOKE else FOLDS
    for k, (a, b) in enumerate(group_split(CV, n_folds, SEED)):
        tr_all, te = CV[a], CV[b]
        fold_file = OUT / f"fold_{ARCH}_{k}_of_{n_folds}_{FINGERPRINT}.npz"
        if fold_file.exists():
            saved_fold = np.load(fold_file)
            if np.array_equal(saved_fold["idx"], te):
                oof[te] = saved_fold["P"]
                print(f"\n===== fold {k + 1}/{n_folds}: already done in an earlier run, loaded =====")
                continue
        c, d = group_split(tr_all, 8 if not SMOKE else 2, SEED + k)[0]
        print(f"\n===== fold {k + 1}/{n_folds} | train={len(c)} val={len(d)} test={len(te)} =====")
        model, _ = train(ARCH, tr_all[c], tr_all[d])
        oof[te] = predict(model, te, size)
        np.savez_compressed(fold_file, idx=te, P=oof[te])
    th = pick_thresholds(Y[CV], oof[CV])
    print("\nthresholds:", th)
    results["thresholds"] = th
    results["cv"] = report(Y[CV], oof[CV], SRC[CV], th, f"{ARCH} {n_folds}-fold out-of-fold")
    np.savez_compressed(OUT / "oof.npz", P=oof[CV], y=Y[CV], src=SRC[CV], grp=G[CV])

    print("\n===== final model on all CV data =====")
    c, d = group_split(CV, 10 if not SMOKE else 2, SEED + 99)[0]
    final_model, _ = train(ARCH, CV[c], CV[d])
    results["holdout"] = report(Y[HOLD], predict(final_model, HOLD, size), SRC[HOLD], th, "final model on held-out sources")

# %% [markdown]
# ## 9) حفظ النموذج بصيغة ONNX
#
# التحويل والتحقق يشتغلون في عمليات منفصلة، لأن تحميل onnxruntime بعد TensorFlow في نفس العملية ينهار في بعض البيئات.

# %%
if MODE == "final":
    # Rebuild in float32 so the ONNX graph has no float16 ops (slow or unsupported on server CPUs).
    weights = final_model.get_weights()
    keras.mixed_precision.set_global_policy("float32")
    export_model, _, _ = build(ARCH)
    export_model.set_weights(weights)
    final_model = export_model
    final_model.save(OUT / "diabstep_model.keras")
    saved = WORK / "saved_model"
    if saved.exists():
        shutil.rmtree(saved)
    final_model.export(str(saved))
    # tf2onnx 1.16 still calls np.cast[dtype](x), which NumPy 2 removed. Restore it inside the converter process.
    (WORK / "convert_onnx.py").write_text('''
import runpy, sys
import numpy as np
if "cast" not in np.__dict__:
    class _Cast:
        def __getitem__(self, dtype):
            return lambda x: np.asarray(x).astype(dtype)
    np.cast = _Cast()
sys.argv = ["tf2onnx.convert", *sys.argv[1:]]
runpy.run_module("tf2onnx.convert", run_name="__main__", alter_sys=True)
''')
    r = subprocess.run([sys.executable, str(WORK / "convert_onnx.py"), "--saved-model", str(saved),
                        "--output", str(OUT / "diabstep_model.onnx"), "--opset", "17"], capture_output=True, text=True)
    assert (OUT / "diabstep_model.onnx").exists(), r.stderr[-3000:]

    sample = np.stack([tf.image.resize(X[i].astype("float32"), (size, size)).numpy() for i in CV[:32]])
    np.save(WORK / "onnx_check_input.npy", sample)
    np.save(WORK / "onnx_check_keras.npy", final_model.predict(sample, verbose=0))
    check = subprocess.run([sys.executable, "-c", f"""
import numpy as np, onnxruntime as ort
s = ort.InferenceSession(r"{OUT / 'diabstep_model.onnx'}", providers=["CPUExecutionProvider"])
x = np.load(r"{WORK / 'onnx_check_input.npy'}")
o = s.run(None, {{s.get_inputs()[0].name: x}})[0]
print(f"input={{s.get_inputs()[0].name}} output_shape={{o.shape}} max_diff={{np.abs(o - np.load(r'{WORK / 'onnx_check_keras.npy'}')).max():.6f}}")
"""], capture_output=True, text=True)
    print("ONNX check:", check.stdout.strip() or check.stderr[-2000:])
    assert "max_diff" in check.stdout and float(check.stdout.split("max_diff=")[1]) < 1e-3

    config = {
        "version": 2,
        "model": ARCH,
        "img_size": size,
        "input": "RGB 0-255 float32 [N, H, W, 3], no extra preprocessing",
        "output": "softmax [N, 3] in the order of classes",
        "classes": CLASSES,
        **th,
        "rule": "unsupported if p[unsupported] >= t_unsupported; else q = p[ulcer] / (p[ulcer] + p[healthy]): "
                "no_signs if q < t_low, attention if q >= t_high, inconclusive otherwise",
        "labels": {
            "no_signs": "لا مؤشرات ظاهرة",
            "inconclusive": "نتيجة غير حاسمة",
            "attention": "مؤشر يستدعي الانتباه، راجع مختصاً",
            "unsupported": "الصورة غير مناسبة. صوّر جلد القدم عن قرب وبإضاءة جيدة",
        },
        "cv": results["cv"]["summary"],
        "holdout": results["holdout"]["summary"],
        "data": results["counts"],
        "license_note": "Trained on data that includes CC BY-NC sources: non-commercial use only.",
    }
    with open(OUT / "thresholds.json", "w", encoding="utf-8") as f:
        json.dump(config, f, ensure_ascii=False, indent=2)
    print(json.dumps(config, ensure_ascii=False, indent=2))

# %%
with open(OUT / f"report_{MODE}.json", "w", encoding="utf-8") as f:
    json.dump(results, f, ensure_ascii=False, indent=2, default=float)
print(f"\nOutputs in {OUT}:")
for p in sorted(OUT.iterdir()):
    print(f"  {p.name}  {p.stat().st_size / 1e6:.1f} MB")

if ON_COLAB and MODE == "final":
    from google.colab import files as colab_files

    for name in ("diabstep_model.onnx", "thresholds.json", f"report_{MODE}.json"):
        colab_files.download(str(OUT / name))

# %% [markdown]
# ## مصادر البيانات (مطلوب ذكرها)
#
# - **Kaggle DFU (laithjj):** Alzubaidi et al., *Multimedia Tools and Applications* 79(21), 2020; 2021; *Applied Sciences* 10(13), 2020.
# - **FUSeg / AZH (UWM BigData Lab):** Wang et al., *Scientific Reports* 10, 21897 (2020); FUSeg Challenge, *Information* 15(3), 140 (2024); Anisuzzaman et al., *Scientific Reports* (2022). CC BY-NC.
# - **DFUTissue:** uwm-bigdata/DFUTissueSegNet.
# - **Lower Limb and Feet Wound Image Dataset (BUBT, Mendeley hsj38fwnvr):** CC BY 4.0; wound images from WSEG (CC BY-NC).
# - **SCIN (Google Research):** SCIN Data Use License.
# - **11k Hands:** Afifi, *Multimedia Tools and Applications* (2019); academic fair use.
# - **COCO val2017:** Lin et al. (2014); images under Flickr terms.
# - **Medetec wound database:** used for evaluation only.
