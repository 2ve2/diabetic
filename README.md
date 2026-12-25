# DiabStep AI

An open-source mobile app that photographs a diabetic patient's foot and reports whether the photo shows visual signs of a foot ulcer.

> **Not a medical device.** DiabStep reports visual signs for awareness only. It has not been clinically validated, does not diagnose anything and does not replace a doctor. Every result in the app says so.

The app is in Arabic (right-to-left). The code and documentation are in English.

## What it does

- **Check:** frame a close-up of the skin you want to check, inside a square guide. The app rejects photos that are too dark, too bright or blurry before upload. You can also pick a photo from your library.
- **Result:** one of four results: *no visible signs*, *inconclusive*, *needs attention, see a specialist*, or *unsupported photo, please retake*.
- **Follow-up:** save checks on the phone, add which foot and a note, and compare a check with an earlier one side by side.
- **Privacy:**
  - The analysis server never stores photos or logs them.
  - The check history stays on the phone (SQLite). It is never uploaded.
  - There are no accounts.

## How it works

```
 Phone (Expo app)                               Analysis server (FastAPI)
 ───────────────                                ─────────────────────────
 camera / library
   → square crop (768 px)
   → quality check on device ──── JPEG ────→   POST /v1/analyze
                                                 → 224×224 tensor
                                                 → ONNX model (EfficientNet-B0)
   result + Arabic label   ←──── JSON ─────     → thresholds.json decides the result
   → saved on the phone (optional)
```

- **Model v4:** EfficientNet-B0 with three classes: `ulcer`, `healthy` and `unsupported` (not foot skin).
- **Decision rule:** a photo is `unsupported` when p(unsupported) ≥ `t_unsupported`. Otherwise q = p(ulcer) / (p(ulcer) + p(healthy)), and:
  - *no signs* when q < `t_low`
  - *needs attention* when q ≥ `t_high`
  - *inconclusive* in between
- **Thresholds and labels** live only in `thresholds.json`, shipped with the model. v4 uses `t_unsupported` = 0.5, `t_low` = 0.25 and `t_high` = 0.75.

### Results (model v4)

These results are on research datasets and photos held out from training. They are not clinical results.

| Held-out set | Photos | Result |
|---|---|---|
| Medetec foot ulcers | 40 | 100% *needs attention* |
| Phone photos of healthy feet (Mendeley) | 801 | 99.6% *no signs*, 0% *needs attention* |
| Home phone photos of foot skin conditions (SCIN) | 88 | 35% *no signs*, 16% *inconclusive*, 9% *needs attention*, 40% *unsupported* |
| Home phone photos of hands (SCIN) | 125 | 76% *unsupported* |

- **Across all held-out ulcers:** none classed as *no signs*.
- **Healthy feet:** 0.9% classed as *needs attention*.
- **AUC (ulcer vs healthy):** 0.998.
- **Weak spot:** consumer home photos of other skin conditions, the SCIN row above. Tracked in [#16](https://github.com/2ve2/diabetic/issues/16).

## Getting started

You need the model files: `diabstep_model.onnx` and `thresholds.json`. Git does not hold them. Download them from [Releases](https://github.com/2ve2/diabetic/releases) into `server/models/`, or point `DIABSTEP_MODEL_DIR` at their folder.

### With Nix (recommended)

```sh
direnv allow                    # or: nix develop
cd server && pytest             # tests
uvicorn app.main:app --reload --host 0.0.0.0    # analysis server on :8000
```

### Without Nix

You need Python 3.12 and [Bun](https://bun.sh).

```sh
cd server
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
pytest
uvicorn app.main:app --reload --host 0.0.0.0
```

### The app

```sh
cd mobile
cp .env.example .env            # set EXPO_PUBLIC_API_URL to this computer's LAN IP
bun install
bunx expo start                 # open it in Expo Go (SDK 58) on your phone
```

The phone and the computer must be on the same network, or connected through a VPN such as Tailscale.

## Repository layout

| Path | What |
|---|---|
| `mobile/` | Expo (SDK 58) app: React Native, TypeScript, Expo Router, Bun |
| `server/` | FastAPI + ONNX Runtime analysis API, tests, evaluation script |
| `training/` | Training notebook (run it on Kaggle or Colab) and its source script |
| `docs/research/` | Dataset research: sources, licences, overlap with training |

[`AGENTS.md`](AGENTS.md) has the detailed layout, commands, API and project rules.

## Contributing

Contributions are welcome. Look for issues labelled [`good first issue`](https://github.com/2ve2/diabetic/labels/good%20first%20issue) or [`help wanted`](https://github.com/2ve2/diabetic/labels/help%20wanted).

- **Workflow:** fork the repository, work on a branch and open a pull request against `main`.
- **Commit messages:** follow [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(mobile): …` or `fix(server): …`.
- **Checks:** CI runs the server tests, the app typecheck, lint and unit tests, and a notebook sync check. They must pass.
- **Review:** every pull request needs the maintainer's review before it is merged.
- **Project rules:** read the Rules section of [`AGENTS.md`](AGENTS.md). For example: the server never stores images, the history stays on the phone, and all user-facing text is Arabic in `mobile/src/lib/strings.ts`.
- **Medical claims:** a change must not make the app sound like a diagnostic tool.

## License

- **Code:** [Apache License 2.0](LICENSE), © 2026 Abdulrahman Matouk. Besides the usual permissions, it grants every user a licence to any patents the contributors hold on their contributions. Anyone who sues over such a patent loses that licence. See also [`NOTICE`](NOTICE).
- **Trained model files:** [CC BY-NC 4.0](MODEL_LICENSE.md), non-commercial use only, because some of the training data is non-commercial.
- **Training data:** each dataset keeps its own terms. [`MODEL_LICENSE.md`](MODEL_LICENSE.md) lists the sources and their terms.
