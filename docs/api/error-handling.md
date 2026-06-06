# AegisRoute Error Handling Guide

> Reference guide for all RFC 7807 error types in the AegisRoute API.
> Every error response uses `Content-Type: application/problem+json`.

---

## Error Type Registry

All error type URIs use the base `https://aegisroute.dev/errors/` prefix.

### Validation Errors (4xx)

#### `invalid-coordinates` — 400
**Trigger:** `lat` or `lng` value is outside WGS-84 bounds.

```json
{
  "type": "https://aegisroute.dev/errors/invalid-coordinates",
  "title": "Invalid Coordinates",
  "status": 400,
  "detail": "origin.lat must be between -90 and 90, got: 95.3",
  "instance": "/api/v1/routes",
  "requestId": "req_01J8Z4EXAMPLE",
  "errors": [
    { "field": "origin.lat", "message": "Must be between -90 and 90", "value": 95.3 }
  ]
}
```

**Validation rules:**
- `lat`: `-90 ≤ lat ≤ 90`
- `lng`: `-180 ≤ lng ≤ 180`
- Both `lat` and `lng` must be present; neither may be `null`

---

#### `invalid-mode` — 400
**Trigger:** `mode` field contains a value not in `[fastest, flood-safe, shaded, balanced]`.

```json
{
  "type": "https://aegisroute.dev/errors/invalid-mode",
  "title": "Invalid Routing Mode",
  "status": 400,
  "detail": "mode 'eco' is not supported. Valid values: fastest, flood-safe, shaded, balanced.",
  "instance": "/api/v1/routes",
  "requestId": "req_01J8Z4EXAMPLE",
  "errors": [
    { "field": "mode", "message": "Must be one of: fastest, flood-safe, shaded, balanced", "value": "eco" }
  ]
}
```

---

#### `malformed-timestamp` — 400
**Trigger:** `datetime` field cannot be parsed as ISO 8601, or is more than
48 hours in the past.

```json
{
  "type": "https://aegisroute.dev/errors/malformed-timestamp",
  "title": "Malformed Timestamp",
  "status": 400,
  "detail": "datetime '15-07-2025' is not a valid ISO 8601 datetime.",
  "instance": "/api/v1/routes",
  "requestId": "req_01J8Z4EXAMPLE",
  "errors": [
    { "field": "datetime", "message": "Must be a valid ISO 8601 datetime string", "value": "15-07-2025" }
  ]
}
```

---

#### `invalid-uuid` — 400
**Trigger:** A path parameter expected to be a UUID (e.g. `:id` on
`/routes/:id` or `/scores/segment/:id`) does not match UUID v4 format.

```json
{
  "type": "https://aegisroute.dev/errors/invalid-uuid",
  "title": "Invalid UUID",
  "status": 400,
  "detail": "Route ID 'not-a-uuid' is not a valid UUID.",
  "instance": "/api/v1/routes/not-a-uuid",
  "requestId": "req_01J8Z4EXAMPLE"
}
```

---

#### `unauthorized` — 401
**Trigger:** `Authorization` header is missing, the Bearer token is malformed,
the JWT signature is invalid, the token is expired, or the required scope
is absent.

```json
{
  "type": "https://aegisroute.dev/errors/unauthorized",
  "title": "Unauthorized",
  "status": 401,
  "detail": "Bearer token is expired. Please obtain a new token.",
  "instance": "/api/v1/alerts",
  "requestId": "req_01J8Z4EXAMPLE"
}
```

---

#### `route-not-found` — 404
**Trigger:** Route ID is valid UUID format but no route with that ID exists,
or the route has expired (>24 hours since computation).

```json
{
  "type": "https://aegisroute.dev/errors/route-not-found",
  "title": "Route Not Found",
  "status": 404,
  "detail": "Route 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' was not found or has expired.",
  "instance": "/api/v1/routes/a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "requestId": "req_01J8Z4EXAMPLE"
}
```

---

#### `segment-not-found` — 404
**Trigger:** Segment ID does not exist.

---

#### `alert-not-found` — 404
**Trigger:** Alert ID does not exist.

---

#### `duplicate-alert` — 409
**Trigger:** An active alert already exists for the same `segmentId` within
the 15-minute deduplication window.

```json
{
  "type": "https://aegisroute.dev/errors/duplicate-alert",
  "title": "Duplicate Alert",
  "status": 409,
  "detail": "An active alert already exists for segment 'b2c3d4e5-...' (alertId: 01J8Z4EXISTING). Retry after 15 minutes or acknowledge the existing alert.",
  "instance": "/api/v1/alerts",
  "requestId": "req_01J8Z4EXAMPLE"
}
```

---

#### `alert-already-acknowledged` — 409
**Trigger:** `PUT /alerts/:id/acknowledge` called on an alert with
`status: acknowledged`.

---

#### `invalid-alert-payload` — 422
**Trigger:** Alert request passes JSON schema validation but fails semantic
validation (e.g. `frs` value is inconsistent with declared `severity`).

```json
{
  "type": "https://aegisroute.dev/errors/invalid-alert-payload",
  "title": "Invalid Alert Payload",
  "status": 422,
  "detail": "frs value 0.82 is in the 'critical' tier but severity is declared as 'low'. Severity must match the frs tier.",
  "instance": "/api/v1/alerts",
  "requestId": "req_01J8Z4EXAMPLE"
}
```

---

#### `rate-limit-exceeded` — 429
**Trigger:** Client has exceeded the rate limit for an endpoint.

---

### Server Errors (5xx)

#### `internal-error` — 500
**Trigger:** Unhandled exception or unexpected server state.

#### `upstream-unavailable` — 502
**Trigger:** A required external provider (OSRM, OpenWeatherMap, etc.) is
unreachable or returned a 5xx error and no fallback is available.

#### `service-unavailable` — 503
**Trigger:** A critical AegisRoute dependency (database, scoring sidecar)
is unavailable.

---

## Client Handling Recommendations

| Status | Recommended client behaviour |
|---|---|
| 400 | Parse `errors[]` array; highlight invalid fields in UI |
| 401 | Redirect to token refresh flow; do not retry with same token |
| 404 | Display not-found state; do not retry automatically |
| 409 | Display conflict message; do not auto-retry |
| 422 | Parse `detail` field; display semantic error to user |
| 429 | Read `Retry-After` header; back off and retry |
| 500 | Display generic error with `requestId`; do not retry immediately |
| 502 | Display upstream degraded message; retry after 30s |
| 503 | Display maintenance message; read `Retry-After` header |
