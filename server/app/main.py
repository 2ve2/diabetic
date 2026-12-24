"""DiabStep AI analysis API.

Privacy: the image is read into memory, analysed, and discarded. Nothing is
written to disk or logged. The body is sent raw (Content-Type: image/jpeg,
image/png or image/webp) rather than multipart, because multipart uploads
are spooled to temporary files.
"""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from .config import load_thresholds
from .model import Classifier
from .preprocess import InvalidImage, to_tensor

MODEL_DIR = Path(os.environ.get("DIABSTEP_MODEL_DIR", Path(__file__).resolve().parent.parent / "models"))
MAX_UPLOAD_BYTES = int(os.environ.get("DIABSTEP_MAX_UPLOAD_BYTES", 10 * 1024 * 1024))
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.thresholds = load_thresholds(MODEL_DIR / "thresholds.json")
    app.state.classifier = Classifier(MODEL_DIR / "diabstep_model.onnx")
    yield


app = FastAPI(title="DiabStep AI", lifespan=lifespan, docs_url=None, redoc_url=None)


def error(status: int, code: str) -> JSONResponse:
    return JSONResponse({"error": code}, status_code=status)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/v1/analyze")
async def analyze(request: Request):
    ctype = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if ctype not in IMAGE_TYPES:
        return error(415, "unsupported_media_type")

    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_UPLOAD_BYTES:
        return error(413, "image_too_large")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_UPLOAD_BYTES:
            return error(413, "image_too_large")
    if not body:
        return error(422, "empty_body")

    t = request.app.state.thresholds
    clf = request.app.state.classifier

    def run() -> float:
        return float(clf.predict(to_tensor(bytes(body), t.img_size))[0])

    try:
        p = await run_in_threadpool(run)
    except InvalidImage:
        return error(422, "invalid_image")
    finally:
        body.clear()

    result = t.classify(p)
    return {"result": result, "label": t.labels[result], "probability": round(p, 4)}
