"""
ML Classifier Service — loads model assets and provides inference.
"""

import json
import logging
import os
from pathlib import Path

import joblib
import numpy as np

logger = logging.getLogger("shadownet.classifier")

# Resolve paths relative to project root (one level up from Backend/)
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
_MODELS_DIR = _PROJECT_ROOT / "ml" / "models"

MODEL_PATH = _MODELS_DIR / "classifier.joblib"
LABEL_ENCODER_PATH = _MODELS_DIR / "label_encoder.joblib"
FEATURE_COLS_PATH = _MODELS_DIR / "feature_cols.json"

# Classes the model considers benign
BENIGN_CLASSES = {"Benign"}


class ClassifierService:
    """Wraps the trained ML model for flow classification."""

    def __init__(self):
        self.model = None
        self.label_encoder = None
        self.feature_cols: list[str] = []
        self.classes: list[str] = []
        self._loaded = False

    # ── lifecycle ──────────────────────────────────────────────

    def load(self) -> None:
        """Load model, label encoder, and feature schema from disk."""
        logger.info("Loading ML assets from %s", _MODELS_DIR)

        if not MODEL_PATH.exists():
            raise FileNotFoundError(f"Model not found: {MODEL_PATH}")
        if not LABEL_ENCODER_PATH.exists():
            raise FileNotFoundError(f"Label encoder not found: {LABEL_ENCODER_PATH}")
        if not FEATURE_COLS_PATH.exists():
            raise FileNotFoundError(f"Feature columns not found: {FEATURE_COLS_PATH}")

        self.model = joblib.load(MODEL_PATH)
        logger.info("Model loaded: %s", type(self.model).__name__)

        self.label_encoder = joblib.load(LABEL_ENCODER_PATH)
        self.classes = list(self.label_encoder.classes_)
        logger.info("Label encoder loaded - classes: %s", self.classes)

        with open(FEATURE_COLS_PATH, "r") as f:
            self.feature_cols = json.load(f)
        logger.info("Feature schema loaded - %d features", len(self.feature_cols))

        self._loaded = True

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    # ── inference ──────────────────────────────────────────────

    def classify_flow(self, flow) -> dict:
        """
        Classify a single Flow object.

        Returns dict with:
            src_ip, src_port, dst_ip, dst_port, protocol,
            classification, confidence, is_threat
        """
        if not self._loaded:
            raise RuntimeError("ClassifierService not loaded — call .load() first")

        features = flow.extract_features()

        # Build feature vector in the exact column order the model expects
        try:
            vector = np.array([[features[col] for col in self.feature_cols]])
        except KeyError as exc:
            logger.warning("Missing feature %s in flow — skipping", exc)
            return self._unknown_result(flow)

        # Sanitise inf / nan
        vector = np.nan_to_num(vector, nan=0.0, posinf=0.0, neginf=0.0)

        prediction = self.model.predict(vector)[0]
        probabilities = self.model.predict_proba(vector)[0]
        confidence = float(probabilities.max())
        predicted_class = self.label_encoder.inverse_transform([prediction])[0]
        is_threat = predicted_class not in BENIGN_CLASSES

        return {
            "src_ip": flow.src_ip,
            "src_port": flow.src_port,
            "dst_ip": flow.dst_ip,
            "dst_port": flow.dst_port,
            "protocol": flow.protocol,
            "classification": predicted_class,
            "confidence": round(confidence, 4),
            "is_threat": is_threat,
        }

    # ── helpers ────────────────────────────────────────────────

    @staticmethod
    def _unknown_result(flow) -> dict:
        return {
            "src_ip": flow.src_ip,
            "src_port": flow.src_port,
            "dst_ip": flow.dst_ip,
            "dst_port": flow.dst_port,
            "protocol": flow.protocol,
            "classification": "Unknown",
            "confidence": 0.0,
            "is_threat": False,
        }

    def info(self) -> dict:
        """Return metadata about the loaded model."""
        return {
            "model_type": type(self.model).__name__ if self.model else None,
            "classes": self.classes,
            "feature_count": len(self.feature_cols),
            "loaded": self._loaded,
        }
