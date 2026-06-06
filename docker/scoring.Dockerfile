# =============================================================
# docker/scoring.Dockerfile
# AegisRoute — Python FastAPI scoring sidecar Dockerfile
# Stages: base → development | production
# =============================================================

ARG PYTHON_VERSION=3.12

# ── Stage 1: base ─────────────────────────────────────────────
FROM python:${PYTHON_VERSION}-slim AS base
WORKDIR /app/apps/scoring

RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq-dev \
    gcc \
  && rm -rf /var/lib/apt/lists/*

COPY apps/scoring/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# ── Stage 2: development ──────────────────────────────────────
FROM base AS development
COPY apps/scoring ./
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--reload", "--host", "0.0.0.0", "--port", "8000"]

# ── Stage 3: production ───────────────────────────────────────
FROM base AS production
COPY apps/scoring ./
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
