# AegisRoute Swagger UI Setup

This document describes how to serve Swagger UI for the AegisRoute OpenAPI spec.

## Overview

The OpenAPI specification lives at:
```
openapi/aegisroute.openapi.yaml
```

In development, Swagger UI should be served at:
```
http://localhost:3000/api/docs
```

---

## Setup Options

### Option A: swagger-ui-express (Node.js/Express)

Install dependencies:
```bash
npm install swagger-ui-express js-yaml
```

Scaffold (to be implemented by backend developer):
```javascript
// apps/api/src/docs.js  ← implement this file
// DO NOT implement here; this is a contract/setup spec only.

// Required behaviour:
// 1. Load openapi/aegisroute.openapi.yaml (resolve $ref before serving)
// 2. Mount swagger-ui-express at /api/docs
// 3. Only enable in NODE_ENV !== 'production' (or behind auth flag)
// 4. Serve raw spec JSON at GET /api/docs/openapi.json for tooling

// Recommended packages:
//   swagger-ui-express ^5.x
//   @apidevtools/swagger-parser (for $ref resolution + validation)
//   js-yaml (for YAML loading)
```

### Option B: Redoc

```javascript
// Serves Redoc at /api/docs/redoc
// Recommended for external-facing documentation
// Package: redoc (static HTML) or redoc-express
```

---

## Spec Validation in CI

Add to CI pipeline (owned by Dev A):
```bash
# Validate OpenAPI spec
npx @redocly/cli lint openapi/aegisroute.openapi.yaml

# Bundle into single file (resolve all $ref)
npx @redocly/cli bundle openapi/aegisroute.openapi.yaml \
  --output apps/api/openapi/aegisroute.bundled.json
```

The bundled spec (`apps/api/openapi/aegisroute.bundled.json`) is the runtime
copy used by the backend for request validation middleware.

---

## Runtime Request Validation

The backend middleware should validate incoming requests against the bundled
spec. Recommended package: `express-openapi-validator`.

```javascript
// Contract only — implementation owned by backend developer
// Middleware should:
// 1. Load apps/api/openapi/aegisroute.bundled.json
// 2. Validate request body, params, and query against spec
// 3. Return ProblemDetail 400 on schema violations
//    (matching the error format in openapi/schemas/ProblemDetail.yaml)
```

---

## Spec File Locations

| File | Purpose |
|---|---|
| `openapi/aegisroute.openapi.yaml` | Canonical source of truth (modular, with $refs) |
| `apps/api/openapi/aegisroute.bundled.json` | CI-generated bundle for runtime use |
| `apps/api/docs/swagger-setup.md` | This file |
