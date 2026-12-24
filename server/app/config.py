"""Load model thresholds and result labels from thresholds.json.

Two formats are supported:
- v1 (binary model, output [N, 1] = P(ulcer)): t_low, t_high, labels.
- v2 (output softmax [N, 3] over `classes`): adds `classes`, `t_unsupported`
  and an `unsupported` label. See training/README.md for the decision rule.
"""

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

ZONES = ("no_signs", "inconclusive", "attention")
RESULT_KEYS = ZONES  # kept for v1 callers
V2_CLASSES = ("ulcer", "healthy", "unsupported")


@dataclass(frozen=True)
class Thresholds:
    t_low: float
    t_high: float
    labels: dict[str, str]
    img_size: int
    version: int = 1
    t_unsupported: float | None = None

    @property
    def results(self) -> tuple[str, ...]:
        return ZONES + (("unsupported",) if self.version >= 2 else ())

    def classify(self, q: float) -> str:
        """Zone for an ulcer score q in [0, 1]."""
        if q < self.t_low:
            return "no_signs"
        if q < self.t_high:
            return "inconclusive"
        return "attention"

    def decide(self, out: np.ndarray) -> tuple[str, float]:
        """Result and ulcer score for one model output row ([1] for v1, [3] for v2)."""
        out = np.asarray(out, dtype=np.float64).reshape(-1)
        if self.version < 2:
            q = float(out[0])
            return self.classify(q), q
        p_ulcer, p_healthy, p_unsup = out[:3]
        q = float(p_ulcer / max(p_ulcer + p_healthy, 1e-7))
        if p_unsup >= self.t_unsupported:
            return "unsupported", q
        return self.classify(q), q


def load_thresholds(path: Path) -> Thresholds:
    data = json.loads(path.read_text(encoding="utf-8"))
    version = int(data.get("version", 1))
    t_low, t_high = float(data["t_low"]), float(data["t_high"])
    if not 0.0 <= t_low <= t_high <= 1.0:
        raise ValueError(f"{path}: need 0 <= t_low <= t_high <= 1, got {t_low}, {t_high}")
    t_unsup = None
    keys = ZONES
    if version >= 2:
        if tuple(data.get("classes", ())) != V2_CLASSES:
            raise ValueError(f"{path}: v2 needs classes {list(V2_CLASSES)}, got {data.get('classes')}")
        t_unsup = float(data["t_unsupported"])
        if not 0.0 < t_unsup <= 1.0:
            raise ValueError(f"{path}: need 0 < t_unsupported <= 1, got {t_unsup}")
        keys = ZONES + ("unsupported",)
    labels = {k: str(data["labels"][k]) for k in keys}
    return Thresholds(t_low=t_low, t_high=t_high, labels=labels, img_size=int(data.get("img_size", 224)),
                      version=version, t_unsupported=t_unsup)
