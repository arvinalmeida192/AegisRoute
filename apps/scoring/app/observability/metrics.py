"""Lightweight in-process metrics for scoring service."""

from __future__ import annotations

from dataclasses import dataclass, field
from threading import Lock


@dataclass
class MetricsRegistry:
    request_count: int = 0
    error_count: int = 0
    total_latency_ms: float = 0.0
    _lock: Lock = field(default_factory=Lock, repr=False)

    def record_request(self, latency_ms: float, error: bool = False) -> None:
        with self._lock:
            self.request_count += 1
            self.total_latency_ms += latency_ms
            if error:
                self.error_count += 1

    def snapshot(self) -> dict[str, float | int]:
        with self._lock:
            avg = self.total_latency_ms / self.request_count if self.request_count else 0.0
            return {
                "request_count": self.request_count,
                "error_count": self.error_count,
                "avg_latency_ms": round(avg, 2),
            }


metrics = MetricsRegistry()
