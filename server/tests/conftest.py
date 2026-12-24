"""Test fixtures: a tiny fake ONNX model whose output is mean(pixel) / 255.

A black image gives p=0, white gives p=1, so each result zone is reachable
without the real model.
"""

import io
import json

import numpy as np
import onnx
import pytest
from onnx import TensorProto, helper
from PIL import Image

THRESHOLDS = {
    "img_size": 224,
    "t_low": 0.19,
    "t_high": 0.74,
    "labels": {"no_signs": "لا مؤشرات ظاهرة", "inconclusive": "نتيجة غير حاسمة", "attention": "مؤشر يستدعي الانتباه، راجع مختصاً"},
}


def fake_model() -> onnx.ModelProto:
    inp = helper.make_tensor_value_info("image_in", TensorProto.FLOAT, ["N", 224, 224, 3])
    out = helper.make_tensor_value_info("prob", TensorProto.FLOAT, ["N", 1])
    scale = helper.make_tensor("scale", TensorProto.FLOAT, [], [1 / 255])
    nodes = [
        helper.make_node("ReduceMean", ["image_in"], ["mean"], axes=[1, 2, 3], keepdims=1),
        helper.make_node("Reshape", ["mean", "shape"], ["mean2"]),
        helper.make_node("Mul", ["mean2", "scale"], ["prob"]),
    ]
    shape = helper.make_tensor("shape", TensorProto.INT64, [2], [-1, 1])
    graph = helper.make_graph(nodes, "fake", [inp], [out], initializer=[scale, shape])
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)])
    model.ir_version = 8
    onnx.checker.check_model(model)
    return model


@pytest.fixture(scope="session")
def model_dir(tmp_path_factory):
    d = tmp_path_factory.mktemp("models")
    onnx.save(fake_model(), str(d / "diabstep_model.onnx"))
    (d / "thresholds.json").write_text(json.dumps(THRESHOLDS, ensure_ascii=False), encoding="utf-8")
    return d


@pytest.fixture
def client(model_dir, monkeypatch):
    from fastapi.testclient import TestClient

    from app import main

    monkeypatch.setattr(main, "MODEL_DIR", model_dir)
    with TestClient(main.app) as c:
        yield c


THRESHOLDS_V2 = {
    "version": 2,
    "img_size": 224,
    "classes": ["ulcer", "healthy", "unsupported"],
    "t_low": 0.19,
    "t_high": 0.74,
    "t_unsupported": 0.5,
    "labels": {**THRESHOLDS["labels"], "unsupported": "الصورة غير مناسبة"},
}


def fake_model_v2() -> onnx.ModelProto:
    """Softmax-like output from mean colour: [R, G, B] / (R + G + B).
    Red = ulcer, green = healthy, blue = unsupported."""
    inp = helper.make_tensor_value_info("image_in", TensorProto.FLOAT, ["N", 224, 224, 3])
    out = helper.make_tensor_value_info("probs", TensorProto.FLOAT, ["N", 3])
    eps = helper.make_tensor("eps", TensorProto.FLOAT, [], [1e-3])
    nodes = [
        helper.make_node("ReduceMean", ["image_in"], ["rgb"], axes=[1, 2], keepdims=0),  # [N, 3]
        helper.make_node("Add", ["rgb", "eps"], ["rgb_eps"]),
        helper.make_node("ReduceSum", ["rgb_eps", "axis1"], ["total"], keepdims=1),
        helper.make_node("Div", ["rgb_eps", "total"], ["probs"]),
    ]
    axis1 = helper.make_tensor("axis1", TensorProto.INT64, [1], [1])
    graph = helper.make_graph(nodes, "fake_v2", [inp], [out], initializer=[eps, axis1])
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)])
    model.ir_version = 8
    onnx.checker.check_model(model)
    return model


@pytest.fixture(scope="session")
def model_dir_v2(tmp_path_factory):
    d = tmp_path_factory.mktemp("models_v2")
    onnx.save(fake_model_v2(), str(d / "diabstep_model.onnx"))
    (d / "thresholds.json").write_text(json.dumps(THRESHOLDS_V2, ensure_ascii=False), encoding="utf-8")
    return d


@pytest.fixture
def client_v2(model_dir_v2, monkeypatch):
    from fastapi.testclient import TestClient

    from app import main

    monkeypatch.setattr(main, "MODEL_DIR", model_dir_v2)
    with TestClient(main.app) as c:
        yield c


def image_bytes(color, size=(300, 200), fmt="JPEG") -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, fmt)
    return buf.getvalue()


@pytest.fixture
def make_image():
    return image_bytes


@pytest.fixture
def gray_array():
    return lambda v: np.full((1, 224, 224, 3), v, dtype=np.float32)
