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
3. First run, compare model sizes: keep `MODE = "compare"` in the second cell. **Save Version → Save & Run All (Commit)**. It runs in the background, about 3–6 h (the largest model takes most of it).
4. In the finished version, open **Output → report_compare.json**, or read the log. The last line says `BEST: <arch>`.
5. Second run: set `MODE = "final"` and `ARCH = "<best>"`, then Save & Run All again (about 3–8 h). Outputs: `diabstep_model.onnx`, `thresholds.json`, `report_final.json`, `oof.npz`.
6. Copy `diabstep_model.onnx` and `thresholds.json` into `server/models/`.

On Colab: upload the notebook, Runtime → Change runtime type → T4 GPU → Run all, and keep the tab open. Free Colab sessions can stop after a few hours, so prefer Kaggle for `final`.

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

Some training sources are CC BY-NC, so the model is for non-commercial use only. Sources: `docs/research/evaluation-datasets.md`.
