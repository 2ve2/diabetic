# DiabStep AI

[![CI](https://github.com/2ve2/diabetic/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/2ve2/diabetic/actions/workflows/ci.yml)
[![Code license: Apache 2.0](https://img.shields.io/badge/code-Apache%202.0-blue)](LICENSE)
[![Model license: CC BY-NC 4.0](https://img.shields.io/badge/model-CC%20BY--NC%204.0-lightgrey)](MODEL_LICENSE.md)
[![Model release](https://img.shields.io/github/v/release/2ve2/diabetic?label=release)](https://github.com/2ve2/diabetic/releases/tag/model-v4)

An open-source mobile app that photographs a diabetic patient's foot and reports whether the photo shows visual signs of a foot ulcer.

> [!IMPORTANT]
> **Not a medical device.** DiabStep reports visual signs for awareness only. It has not been clinically validated, does not diagnose anything and does not replace a doctor. Every result in the app says so.

The app is in Arabic (right-to-left). The code and documentation are in English.

## What it does

- **Check:** frame a close-up of the skin inside a square guide, or pick a photo from the library. Photos that are too dark, too bright or blurry are rejected before upload.
- **Result:** no visible signs, inconclusive, needs attention, or unsupported photo (retake).
- **Follow-up:** save checks with the foot side and a note, and compare a check with an earlier one.
- **Privacy:** the server never stores photos, the history stays on the phone, and there are no accounts.

## How it works

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant App as Phone app
    participant API as Analysis server
    User->>App: Take or pick a photo
    Note over App: Crop a square<br/>and check its quality
    App->>API: POST /v1/analyze (JPEG)
    Note over API: Run the ONNX model,<br/>then apply thresholds.json
    API-->>App: Result and Arabic label (JSON)
    App-->>User: Result and disclaimer
    opt The user saves the check
        Note over App: Store it in the<br/>on-phone history
    end
```

The server keeps nothing: the photo exists only in memory while it is analysed.

Model v4 has three classes: ulcer, healthy and unsupported (not foot skin). The ulcer score compares only the two skin classes:

```math
q = \frac{p(\text{ulcer})}{p(\text{ulcer}) + p(\text{healthy})}
```

The result follows from the scores, checked from top to bottom:

| Result | When (v4 thresholds) |
|---|---|
| Unsupported, retake | p(unsupported) ≥ 0.50 |
| Needs attention | q ≥ 0.75 |
| Inconclusive | 0.25 ≤ q < 0.75 |
| No visible signs | q < 0.25 |

The thresholds and the Arabic labels live only in `thresholds.json`, which ships with the model.

### Results (model v4)

Photos held out from training. These are research datasets, not clinical results.

| Held-out set | Photos | No signs | Inconclusive | Needs attention | Unsupported |
|---|--:|--:|--:|--:|--:|
| Foot ulcers (Medetec) | 40 | 0.0% | 0.0% | 100.0% | 0.0% |
| Healthy feet, phone photos (Mendeley) | 801 | 99.6% | 0.2% | 0.0% | 0.1% |
| Foot skin conditions, home photos (SCIN) | 88 | 35.2% | 15.9% | 9.1% | 39.8% |
| Hands, home photos (SCIN) | 125 | 12.0% | 6.4% | 5.6% | 76.0% |

- No held-out ulcer was classed as *no signs*. AUC (ulcer vs healthy) is 0.998.
- The weak spot is home photos of other skin conditions (the SCIN rows), tracked in [#16](https://github.com/2ve2/diabetic/issues/16).

## Getting started

Download `diabstep_model.onnx` and `thresholds.json` from the [model-v4 release](https://github.com/2ve2/diabetic/releases/tag/model-v4) into `server/models/`. Git does not hold the model.

### Server, with Nix

```sh
# enter the dev shell (or: nix develop)
direnv allow

cd server
pytest

# start the analysis server on port 8000
uvicorn app.main:app --reload --host 0.0.0.0
```

### Server, without Nix

You need Python 3.12.

```sh
cd server
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
pytest
uvicorn app.main:app --reload --host 0.0.0.0
```

### App

You need [Bun](https://bun.sh) and the Expo Go app (SDK 58) on your phone.

```sh
cd mobile

# then set EXPO_PUBLIC_API_URL in .env to this computer's LAN IP
cp .env.example .env

bun install
bunx expo start
```

Scan the QR code with Expo Go. The phone and the computer must be on the same network, or on a VPN such as Tailscale.

## Repository layout

| Path | What |
|---|---|
| `mobile/` | Expo app: React Native, TypeScript, Expo Router, Bun |
| `server/` | FastAPI and ONNX Runtime analysis API, tests, evaluation script |
| `training/` | Training notebook for Kaggle or Colab, and its source script |
| `docs/research/` | Dataset research: sources, licences, overlap with training |

[AGENTS.md](AGENTS.md) has the detailed layout, commands, API and project rules.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. In short:

1. Pick an issue labelled [help wanted](https://github.com/2ve2/diabetic/labels/help%20wanted) or [good first issue](https://github.com/2ve2/diabetic/labels/good%20first%20issue).
2. For a new idea, open a Proposal issue and wait until it is approved.
3. Every pull request links an approved issue, passes CI and is reviewed by the maintainer.

## License

| What | License |
|---|---|
| Code | [Apache License 2.0](LICENSE), © 2026 Abdulrahman Matouk |
| Trained model files | [CC BY-NC 4.0](MODEL_LICENSE.md), non-commercial use only |
| Training data | Each dataset keeps its own terms, listed in [MODEL_LICENSE.md](MODEL_LICENSE.md) |

The Apache License also grants you the contributors' patent rights that their contributions need. Anyone who sues claiming the project infringes a patent loses those rights.

The name "DiabStep AI" is not licensed. Forks and derived apps must use a different name, as stated in [NOTICE](NOTICE).
