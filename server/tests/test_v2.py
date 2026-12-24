"""Three-class model (thresholds.json v2): ulcer / healthy / unsupported."""

import json

import numpy as np
import pytest

from app.config import load_thresholds
from tests.conftest import THRESHOLDS_V2


def post(client, data):
    return client.post("/v1/analyze", content=data, headers={"Content-Type": "image/png"})


@pytest.mark.parametrize(
    "color, result",
    [
        ((255, 0, 0), "attention"),  # ulcer
        ((0, 255, 0), "no_signs"),  # healthy
        ((0, 0, 255), "unsupported"),  # not foot skin
        ((128, 128, 0), "inconclusive"),  # q = 0.5
    ],
)
def test_v2_results(client_v2, make_image, color, result):
    r = post(client_v2, make_image(color, fmt="PNG"))
    assert r.status_code == 200
    body = r.json()
    assert body["result"] == result
    assert body["label"] == THRESHOLDS_V2["labels"][result]
    assert 0.0 <= body["probability"] <= 1.0


def test_v2_unsupported_wins_over_zones(model_dir_v2):
    t = load_thresholds(model_dir_v2 / "thresholds.json")
    assert t.decide(np.array([0.3, 0.1, 0.6])) == ("unsupported", pytest.approx(0.75))
    assert t.decide(np.array([0.1, 0.5, 0.4]))[0] == "no_signs"  # p_unsup below 0.5
    assert t.results == ("no_signs", "inconclusive", "attention", "unsupported")


def test_v1_decide_unchanged(model_dir):
    t = load_thresholds(model_dir / "thresholds.json")
    assert t.decide(np.array([0.9])) == ("attention", pytest.approx(0.9))
    assert t.results == ("no_signs", "inconclusive", "attention")


@pytest.mark.parametrize(
    "change",
    [
        {"classes": ["healthy", "ulcer", "unsupported"]},  # wrong order
        {"t_unsupported": 0},
        {"labels": {k: v for k, v in THRESHOLDS_V2["labels"].items() if k != "unsupported"}},
    ],
)
def test_v2_config_validation(tmp_path, change):
    (tmp_path / "thresholds.json").write_text(json.dumps({**THRESHOLDS_V2, **change}), encoding="utf-8")
    with pytest.raises((ValueError, KeyError)):
        load_thresholds(tmp_path / "thresholds.json")


def test_evaluate_v2(model_dir_v2, tmp_path, capsys):
    from PIL import Image

    from scripts.evaluate import main

    for name, color in (("red", (255, 0, 0)), ("blue", (0, 0, 255))):
        (tmp_path / name).mkdir()
        Image.new("RGB", (64, 64), color).save(tmp_path / name / "a.png")
    main([str(tmp_path / "red"), str(tmp_path / "blue"), "--model-dir", str(model_dir_v2), "--tta"])
    out = capsys.readouterr().out
    assert "unsupported" in out.splitlines()[2]  # header has the 4th column
    assert "red | 1 | 0 (0%) | 0 (0%) | 1 (100%) | 0 (0%)" in out
    assert "blue | 1 | 0 (0%) | 0 (0%) | 0 (0%) | 1 (100%)" in out
