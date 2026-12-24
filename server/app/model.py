"""ONNX Runtime wrapper for the ulcer classifier."""

from pathlib import Path

import numpy as np
import onnxruntime as ort


class Classifier:
    def __init__(self, model_path: Path):
        self.session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
        self.input_name = self.session.get_inputs()[0].name

    def predict(self, batch: np.ndarray) -> np.ndarray:
        """batch: float32 [N, H, W, 3] in 0-255. Returns ulcer probability, shape [N]."""
        out = self.session.run(None, {self.input_name: batch})[0]
        return np.asarray(out, dtype=np.float32).reshape(len(batch))
