"""ONNX Runtime wrapper for the classifier."""

from pathlib import Path

import numpy as np
import onnxruntime as ort


class Classifier:
    def __init__(self, model_path: Path):
        self.session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
        self.input_name = self.session.get_inputs()[0].name

    def predict(self, batch: np.ndarray) -> np.ndarray:
        """batch: float32 [N, H, W, 3] in 0-255. Returns the raw output, shape [N, K]
        (K=1: P(ulcer) for the v1 model; K=3: softmax over ulcer/healthy/unsupported for v2)."""
        out = self.session.run(None, {self.input_name: batch})[0]
        return np.asarray(out, dtype=np.float32).reshape(len(batch), -1)
