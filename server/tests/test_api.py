import io
import os
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from app.config import load_thresholds
from app.preprocess import InvalidImage, to_tensor

REAL_MODELS = Path(__file__).resolve().parent.parent / "models"


def post(client, data, ctype="image/jpeg"):
    return client.post("/v1/analyze", content=data, headers={"Content-Type": ctype})


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


@pytest.mark.parametrize(
    "color, result",
    [((0, 0, 0), "no_signs"), ((128, 128, 128), "inconclusive"), ((255, 255, 255), "attention")],
)
def test_result_zones(client, make_image, color, result):
    r = post(client, make_image(color))
    assert r.status_code == 200
    body = r.json()
    assert body["result"] == result
    assert body["label"]  # comes from thresholds.json
    assert 0.0 <= body["probability"] <= 1.0


def test_png_and_webp(client, make_image):
    assert post(client, make_image((255, 255, 255), fmt="PNG"), "image/png").json()["result"] == "attention"
    assert post(client, make_image((0, 0, 0), fmt="WEBP"), "image/webp").json()["result"] == "no_signs"


def test_rejects_wrong_content_type(client, make_image):
    assert post(client, make_image((0, 0, 0)), "application/octet-stream").status_code == 415


def test_rejects_non_image(client):
    r = post(client, b"not an image at all")
    assert r.status_code == 422
    assert r.json() == {"error": "invalid_image"}


def test_rejects_empty(client):
    assert post(client, b"").json() == {"error": "empty_body"}


def test_rejects_oversize(client, monkeypatch):
    from app import main

    monkeypatch.setattr(main, "MAX_UPLOAD_BYTES", 100)
    r = post(client, b"x" * 101)
    assert r.status_code == 413


def test_no_files_written(client, make_image, tmp_path, monkeypatch):
    """The upload must not touch the temp directory."""
    monkeypatch.setenv("TMPDIR", str(tmp_path))
    import tempfile

    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path))
    big = make_image((10, 20, 30), size=(2000, 1500), fmt="PNG")
    assert len(big) > 1024 * 10
    assert post(client, big, "image/png").status_code == 200
    assert list(tmp_path.iterdir()) == []


def test_tensor_shape_and_range(make_image):
    x = to_tensor(make_image((255, 0, 0), size=(640, 480)), 224)
    assert x.shape == (1, 224, 224, 3) and x.dtype == np.float32
    assert x.max() <= 255 and x.min() >= 0
    assert x[0, 112, 112, 0] > 200  # red kept as 0-255, no normalization


def test_center_crop_keeps_middle():
    # Wide image: red middle square, blue side bands that the crop must drop.
    img = Image.new("RGB", (300, 100), (0, 0, 255))
    img.paste((255, 0, 0), (100, 0, 200, 100))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    x = to_tensor(buf.getvalue(), 224)
    assert x[0, :, :, 0].mean() > 250 and x[0, :, :, 2].mean() < 5


def test_exif_rotation_applied():
    # 200x100 image stored with orientation=6 (rotate 90) is 100x200 when shown.
    img = Image.new("RGB", (200, 100), (0, 0, 0))
    img.paste((255, 255, 255), (0, 0, 100, 100))  # left half white
    exif = Image.Exif()
    exif[0x0112] = 6
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif.tobytes(), quality=100)
    from app.preprocess import load_image

    assert load_image(buf.getvalue()).size == (100, 200)


def test_gif_refused():
    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, "GIF")
    with pytest.raises(InvalidImage):
        to_tensor(buf.getvalue(), 224)


def test_threshold_boundaries(model_dir):
    t = load_thresholds(model_dir / "thresholds.json")
    assert t.classify(t.t_low - 1e-6) == "no_signs"
    assert t.classify(t.t_low) == "inconclusive"
    assert t.classify(t.t_high - 1e-6) == "inconclusive"
    assert t.classify(t.t_high) == "attention"


@pytest.mark.skipif(not (REAL_MODELS / "diabstep_model.onnx").exists(), reason="real model not present")
def test_real_model_smoke(make_image):
    from app.model import Classifier

    t = load_thresholds(REAL_MODELS / "thresholds.json")
    clf = Classifier(REAL_MODELS / "diabstep_model.onnx")
    out = clf.predict(to_tensor(make_image((200, 160, 140)), t.img_size))
    assert out.shape[0] == 1 and np.all((out >= 0) & (out <= 1))
    result, q = t.decide(out[0])
    assert result in t.results and 0.0 <= q <= 1.0
    batch = np.concatenate([to_tensor(make_image((200, 160, 140)), t.img_size)] * 2)
    assert clf.predict(batch).shape[0] == 2


def test_tta_views_shapes_and_flips():
    from app.preprocess import tta_views

    img = Image.new("RGB", (300, 200), (0, 0, 0))
    img.paste((255, 0, 0), (50, 0, 150, 100))  # red block top-left of the 200x200 center square
    v = tta_views(img, 224)
    assert v.shape == (8, 224, 224, 3) and v.dtype == np.float32 and v.flags.c_contiguous
    assert v[0, 10, 10, 0] > 200  # original: red at top-left
    assert v[1, 10, 213, 0] > 200  # left-right flip: red at top-right
    assert v[2, 213, 10, 0] > 200  # up-down flip: red at bottom-left
    assert v[3, 213, 213, 0] > 200  # rotated 180: red at bottom-right
