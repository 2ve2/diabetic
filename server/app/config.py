"""Load model thresholds and result labels from thresholds.json."""

import json
from dataclasses import dataclass
from pathlib import Path

RESULT_KEYS = ("no_signs", "inconclusive", "attention")


@dataclass(frozen=True)
class Thresholds:
    t_low: float
    t_high: float
    labels: dict[str, str]
    img_size: int

    def classify(self, p: float) -> str:
        if p < self.t_low:
            return "no_signs"
        if p < self.t_high:
            return "inconclusive"
        return "attention"


def load_thresholds(path: Path) -> Thresholds:
    data = json.loads(path.read_text(encoding="utf-8"))
    t_low, t_high = float(data["t_low"]), float(data["t_high"])
    if not 0.0 <= t_low <= t_high <= 1.0:
        raise ValueError(f"{path}: need 0 <= t_low <= t_high <= 1, got {t_low}, {t_high}")
    labels = {k: str(data["labels"][k]) for k in RESULT_KEYS}
    return Thresholds(t_low=t_low, t_high=t_high, labels=labels, img_size=int(data.get("img_size", 224)))
