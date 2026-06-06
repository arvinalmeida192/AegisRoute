"""AegisRoute Scoring Service — FRS/SS environmental scoring sidecar."""

from __future__ import annotations

import os

from fastapi import FastAPI, Header, HTTPException

from app.api.routes import router as scoring_router

app = FastAPI(
    title="AegisRoute Scoring Service",
    version="1.0.0",
    description="Environmental FRS/SS scoring and spatial overlap helpers for AegisRoute SDD v1.0",
)

app.include_router(scoring_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "aegisroute-scoring"}


def _check_metrics_auth(authorization: str | None = None, x_metrics_token: str | None = None) -> None:
    expected = os.environ.get("METRICS_TOKEN")
    if not expected:
        return
    bearer = authorization[7:].strip() if authorization and authorization.startswith("Bearer ") else None
    if bearer == expected or x_metrics_token == expected:
        return
    raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/metrics")
async def prometheus_metrics(
    authorization: str | None = Header(default=None),
    x_metrics_token: str | None = Header(default=None, alias="X-Metrics-Token"),
) -> str:
    _check_metrics_auth(authorization, x_metrics_token)
    from app.observability.metrics import metrics

    snap = metrics.snapshot()
    lines = [
        "# HELP aegisroute_scoring_requests_total Total scoring requests",
        "# TYPE aegisroute_scoring_requests_total counter",
        f"aegisroute_scoring_requests_total {snap['request_count']}",
        "# HELP aegisroute_scoring_errors_total Total scoring errors",
        "# TYPE aegisroute_scoring_errors_total counter",
        f"aegisroute_scoring_errors_total {snap['error_count']}",
        "# HELP aegisroute_scoring_avg_latency_ms Average request latency",
        "# TYPE aegisroute_scoring_avg_latency_ms gauge",
        f"aegisroute_scoring_avg_latency_ms {snap['avg_latency_ms']}",
    ]
    return "\n".join(lines) + "\n"
