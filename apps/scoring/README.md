# AegisRoute Scoring Service

Python FastAPI sidecar for environmental route scoring.

> **Implementation pending** — scoring algorithms are owned by the scoring engine phase.

## Stack

- Python 3.12+
- FastAPI
- Uvicorn

## Local Development

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Health Check

```
GET /health → { "status": "ok", "service": "aegisroute-scoring" }
```
