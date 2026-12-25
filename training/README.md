# Training

| File | What |
|---|---|
| `diabstep_v4.py` | Source of the v4 training notebook (percent format, `# %%` cells). Edit this one. |
| `DiabStep_Training_v4.ipynb` | Generated from the `.py` for Kaggle or Colab. Do not edit by hand. |
| `build_notebook.py` | `.py` → `.ipynb` converter. |
| `DiabStep_Training_v3.ipynb` | Previous model (binary, Kaggle DFU + FUSeg), kept for reference. |

## Run on Kaggle (recommended)

1. kaggle.com → Create → New Notebook → File → Import Notebook → upload `DiabStep_Training_v4.ipynb`.
2. Settings: **Accelerator: GPU T4 x2** (or P100), **Internet: On** (needs a phone-verified account).
   Right panel → **Add Input → Datasets** → search `laithjj/diabetic-foot-ulcer-dfu` → add it. Background runs can't attach it through `kagglehub`.
3. Compare model sizes (done once, see #11): set `MODE = "compare"` in the second cell. **Save Version → Save & Run All (Commit)**. It runs in the background, about 3–6 h (the largest model takes most of it).
4. In the finished version, open **Output → report_compare.json**, or read the log. The last line says `BEST: <arch>`.
5. Final run (the default now: `MODE = "final"`, `ARCH = "b0"`): Save & Run All (about 7–9 h). Outputs: `diabstep_model.onnx`, `thresholds.json`, `report_final.json`, `oof.npz`.
6. Copy `diabstep_model.onnx` and `thresholds.json` into `server/models/`.

## Run on Colab

1. colab.research.google.com → File → Upload notebook → `DiabStep_Training_v4.ipynb`.
2. Runtime → Change runtime type → **T4 GPU**.
3. Set `MODE` (and `ARCH` for `final`) in the second cell, then Runtime → **Run all**. Allow Google Drive access when asked.
4. Outputs and progress go to `MyDrive/diabstep_v4/`. Free sessions can drop after a few hours: run all again and it resumes. Compare skips finished architectures; final loads finished folds. Progress is reused only when the data is identical (checked by a fingerprint).

Kaggle also resumes within its `/kaggle/working` output, but a new version starts with an empty folder.

## Smoke test locally (CPU, a few minutes)

```sh
nix develop .#training
DIABSTEP_SMOKE=1 DIABSTEP_WORK=/tmp/diabstep-smoke DIABSTEP_MODE=compare python training/diabstep_v4.py
DIABSTEP_SMOKE=1 DIABSTEP_WORK=/tmp/diabstep-smoke DIABSTEP_MODE=final   python training/diabstep_v4.py
python training/build_notebook.py training/diabstep_v4.py training/DiabStep_Training_v4.ipynb
```

Smoke mode takes about 40 images per source, trains 1 epoch, and skips the two large downloads (11k Hands, COCO). It checks that every step runs, not accuracy.

## Model output (v4)

- ONNX input: `[N, S, S, 3]` float32 RGB 0–255, where `S = img_size` in `thresholds.json` (224, 260 or 300 by architecture).
- ONNX output: softmax `[N, 3]` over `classes = ["ulcer", "healthy", "unsupported"]`.
- Decision: `unsupported` if `p[unsupported] >= t_unsupported`; otherwise `q = p[ulcer] / (p[ulcer] + p[healthy])`, giving `no_signs` (q < t_low), `attention` (q ≥ t_high) or `inconclusive`.
- Thresholds come from out-of-fold predictions: at most 1% of ulcers in "no signs", at most 1% of healthy skin in "attention", at most 2% of real foot photos rejected.
- Safety limits on top: `t_low ≤ 0.25`, `t_high ≥ 0.75`, `t_unsupported ≥ 0.5`. On research data the model separates the classes almost perfectly, so data-driven thresholds alone collapse the "inconclusive" zone (the compare run gave t_low = t_high = 0.88). Real phone photos are harder. `thresholds.json` keeps the raw values under `data_driven`.

Some training sources are CC BY-NC, so the model is for non-commercial use only. Sources: `docs/research/evaluation-datasets.md`.
