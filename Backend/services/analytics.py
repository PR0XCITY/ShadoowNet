"""
Live Threat Analytics — tracks running statistics during replay.
"""

import logging
from collections import defaultdict

logger = logging.getLogger("shadownet.analytics")

BENIGN_CLASSES = {"Benign"}


class AnalyticsTracker:
    """Accumulates flow classification results and produces live stats."""

    def __init__(self):
        self.reset()

    def reset(self) -> None:
        self.total_flows = 0
        self.benign_flows = 0
        self.threat_flows = 0
        self.class_counts: dict[str, int] = defaultdict(int)

    def record(self, classification: str) -> None:
        """Record a single flow classification."""
        self.total_flows += 1
        self.class_counts[classification] += 1
        if classification in BENIGN_CLASSES:
            self.benign_flows += 1
        else:
            self.threat_flows += 1

    @property
    def threat_percentage(self) -> float:
        if self.total_flows == 0:
            return 0.0
        return round((self.threat_flows / self.total_flows) * 100, 2)

    def snapshot(self) -> dict:
        """Return current analytics state as a JSON-serialisable dict."""
        return {
            "total_flows": self.total_flows,
            "benign_flows": self.benign_flows,
            "threat_flows": self.threat_flows,
            "threat_percentage": self.threat_percentage,
            "class_counts": dict(self.class_counts),
        }
