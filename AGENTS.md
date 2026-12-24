# DiabStep AI

Mobile app that photographs a diabetic patient's foot and reports visual signs of a foot ulcer. Not a diagnostic tool: every result shown to the user carries a "does not replace a doctor" notice.

## Layout

- `server/`: FastAPI + ONNX Runtime analysis API.
  - `app/main.py`: routes (`GET /health`, `POST /v1/analyze`).
  - `app/preprocess.py`: bytes → `[1, 224, 224, 3]` float32 tensor (EXIF rotate, center square crop, bilinear resize, values 0–255, no normalization).
  - `app/model.py`: ONNX session; input name read from `session.get_inputs()[0].name`.
  - `app/config.py`: loads `t_low`, `t_high`, `labels` from `thresholds.json`.
  - `models/`: `diabstep_model.onnx` and `thresholds.json`. Git-ignored; get them from Releases.
  - `tests/`: pytest, using a generated fake ONNX model (output = mean pixel / 255). One smoke test uses the real model when it is present.
- `app/`: Expo (React Native + TypeScript) client. Not started yet.

## Commands

Run everything inside the Nix dev shell (`direnv allow` or `nix develop`).

```sh
cd server
pytest                                  # tests
uvicorn app.main:app --reload           # dev server on :8000
```

Model files can live elsewhere: set `DIABSTEP_MODEL_DIR`. Upload limit: `DIABSTEP_MAX_UPLOAD_BYTES` (default 10 MB).

## API

`POST /v1/analyze` with the raw image as the body, `Content-Type: image/jpeg | image/png | image/webp`.

- 200 `{"result": "no_signs" | "inconclusive" | "attention", "label": "<Arabic text>", "probability": 0.0123}`
- 413 `image_too_large`, 415 `unsupported_media_type`, 422 `invalid_image` | `empty_body`, all as `{"error": "<code>"}`. The app maps codes to Arabic messages.

## Rules

- The server never stores images: no disk writes, no logging of bodies. Raw bodies are used instead of multipart because multipart uploads spill to temp files. `tests/test_api.py::test_no_files_written` guards this.
- Thresholds and result labels come only from `thresholds.json`; never hard-code them.
- Training inputs were square close-up patches (crop around the wound), so the client should frame a square close-up of the area to check.
- Follow-up history lives on the user's phone only.
- Code, commits, and docs in English; user-facing app text in Arabic.
