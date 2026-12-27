# DiabStep AI

Mobile app that photographs a diabetic patient's foot and reports visual signs of a foot ulcer. Not a diagnostic tool: every result shown to the user carries a "does not replace a doctor" notice.

## Layout

- `server/`: FastAPI + ONNX Runtime analysis API.
  - `app/main.py`: routes (`GET /health`, `POST /v1/analyze`).
  - `app/preprocess.py`: bytes → `[1, 224, 224, 3]` float32 tensor (EXIF rotate, center square crop, bilinear resize, values 0–255, no normalization).
  - `app/model.py`: ONNX session; input name read from `session.get_inputs()[0].name`.
  - `app/config.py`: loads `thresholds.json`. v1: binary model (`t_low`, `t_high`). v2: three classes (`ulcer`, `healthy`, `unsupported`) plus `t_unsupported`. `Thresholds.decide()` holds the decision rule.
  - `models/`: `diabstep_model.onnx` and `thresholds.json`. Git-ignored. The permanent copy is the GitHub release `model-v4` (also `.keras`, `report_final.json`, `SHA256SUMS`, licence). Locally this folder is the one place for model files: keep the current model's files here (check with `sha256sum -c SHA256SUMS`) and no older versions.
  - `tests/`: pytest, using a generated fake ONNX model (output = mean pixel / 255). One smoke test uses the real model when it is present.
- `server/scripts/evaluate.py`: scores folders of images (`--stability N`, `--tta`, `--limit K`, `--csv`). Held-out data lives in `server/data/` (git-ignored); sources and licences are in `docs/research/evaluation-datasets.md`.
- `training/`: model training. Edit `diabstep_v4.py` (percent-format cells) and regenerate `DiabStep_Training_v4.ipynb` with `build_notebook.py`. How to run it on Kaggle: `training/README.md`.
- `mobile/`: Expo (SDK 58, React Native + TypeScript) app, Expo Router, Bun. Arabic only, RTL forced.
  - `src/app/`: screens (`index` home, `capture` full-screen 3:4 camera with flash and gallery pick, `result`, `history`, `check/[id]`, `compare`, `tips` photo tips, shown before the first check). Non-route code lives outside `src/app/`.
  - `src/components/TipArt.tsx`: the drawings of the photo tips screen (`react-native-svg`, theme colours, decorative).
  - `src/components/Icon.tsx`: every icon, by name (SF Symbols on iOS, Material Symbols on Android via `expo-symbols`). `src/lib/haptics.ts`: light haptics, iOS only.
  - `src/lib/history.ts`: on-device history (SQLite `diabstep.db` via `SQLiteProvider` in `_layout.tsx`; photos in `Paths.document/checks/`, stored by file name only).
  - `src/lib/api.ts`: calls `/v1/analyze`; `src/lib/image.ts`: square crop (the guide frame's area via `frame.ts`, or the center for library photos) and the pre-upload quality check; `src/lib/strings.ts`: all Arabic UI text.
  - `src/lib/quality.ts` (brightness, Laplacian sharpness), `png.ts` (pure-JS PNG decoder on fflate), `quality-config.ts` (the limits). Pure TypeScript, tested with `bun test`; tuned with `scripts/quality/` (see its README).
  - `mobile/AGENTS.md`: Expo's own rules (install packages with `bunx @expo/agent-cli install`, check docs before using Expo APIs).

## Commands

Run everything inside the Nix dev shell (`direnv allow` or `nix develop`).

```sh
cd server
pytest                                  # tests
uvicorn app.main:app --reload --host 0.0.0.0   # dev server on :8000, reachable from the phone
```

```sh
cd mobile
cp .env.example .env                    # set EXPO_PUBLIC_API_URL to this computer's LAN IP
bun install
bunx expo start                         # open in Expo Go (SDK 58)
bunx @expo/agent-cli typecheck && bunx @expo/agent-cli lint
bun test && bunx tsc -p tsconfig.bun.json   # unit tests; tests and scripts have their own tsconfig (Bun types clash with RN)
```

```sh
nix develop .#training                  # CPU TensorFlow, for notebook smoke tests only
DIABSTEP_SMOKE=1 DIABSTEP_WORK=/tmp/diabstep-smoke DIABSTEP_MODE=compare python training/diabstep_v4.py
python training/build_notebook.py training/diabstep_v4.py training/DiabStep_Training_v4.ipynb   # commit the regenerated notebook; CI checks it matches
```

Model files can live elsewhere: set `DIABSTEP_MODEL_DIR`. Upload limit: `DIABSTEP_MAX_UPLOAD_BYTES` (default 10 MB).

## API

`POST /v1/analyze` with the raw image as the body, `Content-Type: image/jpeg | image/png | image/webp`.

- 200 `{"result": "no_signs" | "inconclusive" | "attention" | "unsupported", "label": "<Arabic text>", "probability": 0.0123}`. `unsupported` only comes from a v2 model and means "retake". `probability` is the ulcer score q.
- 413 `image_too_large`, 415 `unsupported_media_type`, 422 `invalid_image` | `empty_body`, all as `{"error": "<code>"}`. The app maps codes to Arabic messages.

## Rules

- The server never stores images: no disk writes, no logging of bodies. Raw bodies are used instead of multipart because multipart uploads spill to temp files. `tests/test_api.py::test_no_files_written` guards this.
- Thresholds and result labels come only from `thresholds.json`; never hard-code them.
- Training inputs are mostly square close-ups of foot skin, so the client frames a square close-up of the area to check.
- In the training script, run ONNX conversion and onnxruntime checks in subprocesses: importing onnxruntime after TensorFlow segfaults in some builds.
- Follow-up history lives on the user's phone only.
- Every result screen shows the medical disclaimer (`t.disclaimer`).
- The photo quality check fails open: if it errors, the photo is analysed anyway. Its limits are deliberately loose; change them only after re-running `scripts/quality/`.
- Temporary photos are deleted from the app cache after use. A saved check gets its own copy in the documents folder. The history is not encrypted (SQLCipher would need a development build).
- Schema changes: bump `SCHEMA_VERSION` in `history.ts` and add a migration step in the same transaction; never drop the user's data.
- Code, commits, and docs in English; user-facing app text in Arabic.
- Conventional commit messages (`feat:`, `fix:`, `docs:` …); a local hook and CI enforce them.
- Code is Apache-2.0 (`LICENSE`, copyright in `NOTICE`); trained model files are CC BY-NC 4.0 (`MODEL_LICENSE.md`) because some training data is non-commercial. Keep `MODEL_LICENSE.md` in step with the training sources.
- CI (`.github/workflows/ci.yml`) runs on every pull request: server pytest, app `tsc` (app and Bun configs), `expo lint`, `bun test`, notebook-in-sync, commit subjects. `main` only changes through reviewed pull requests.
