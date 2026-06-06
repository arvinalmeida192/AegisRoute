# AegisRoute API Standards & Conventions

> This document defines the authoritative API design standards for AegisRoute.
> All endpoints defined in `openapi/aegisroute.openapi.yaml` must conform
> to these conventions. Backend and frontend developers should treat this
> document as the style guide for all API work.

---

## 1. Versioning Strategy

AegisRoute uses **URI path versioning**:

```
/api/v1/routes
/api/v2/routes   ← future breaking change
```

**Rules:**
- All endpoints are prefixed with `/api/v{n}`.
- Non-breaking changes (new optional fields, new endpoints) may be added
  to an existing version without a version bump.
- Breaking changes (removed fields, changed types, changed semantics) require
  a new version (`/api/v2`).
- Deprecated versions are supported for a minimum of 6 months after the
  new version launches. Deprecation is signalled via the `Deprecation` and
  `Sunset` response headers.

**Deprecation headers:**
```
Deprecation: Sat, 01 Jan 2027 00:00:00 GMT
Sunset: Mon, 01 Jul 2027 00:00:00 GMT
Link: <https://aegisroute.dev/docs/migration/v1-to-v2>; rel="successor-version"
```

---

## 2. Naming Conventions

### Schema names
Use **PascalCase** for all schema objects:
```
RouteRequest  RouteResult  RouteSegment
FloodScore    ShadeScore   WeatherDTO
AlertDTO      ProblemDetail  HealthStatus
```

### Path segments
Use **kebab-case** for multi-word path segments:
```
/flood-safe          ✓
/floodSafe           ✗
/flood_safe          ✗

/route-segments      ✓
/routeSegments       ✗
```

### Query parameters
Use **camelCase** for query parameters:
```
?segmentId=...       ✓
?segment_id=...      ✗
?SegmentId=...       ✗
```

### JSON field names
Use **camelCase** for all JSON body and response fields:
```json
{ "segmentId": "...", "frs_tier": "low", "rainfall_mm_h": 12.4 }
```
Exception: fields with units use **snake_case with unit suffix** for clarity:
```
rainfall_mm_h   temperature_c   length_m   duration_s   bearing_deg
```

### Enum values
Use **kebab-case** for enum values:
```
flood-safe   tree-lined   flood-prone
```
Exception: tier/severity values use lowercase single words:
```
low   moderate   high   critical
```

---

## 3. HTTP Status Codes

| Status | When to use |
|--------|-------------|
| `200 OK` | Successful GET or PUT |
| `201 Created` | Successful POST that creates a resource |
| `400 Bad Request` | Malformed input (invalid types, out-of-range values, unparseable JSON) |
| `401 Unauthorized` | Missing or invalid Bearer token |
| `404 Not Found` | Resource ID does not exist or has expired |
| `409 Conflict` | Duplicate resource or invalid state transition |
| `422 Unprocessable Entity` | Valid JSON but failed semantic/business validation |
| `429 Too Many Requests` | Rate limit exceeded |
| `500 Internal Server Error` | Unexpected server failure |
| `502 Bad Gateway` | Upstream provider unreachable or returned error |
| `503 Service Unavailable` | AegisRoute temporarily unavailable |

**Do not use:**
- `204 No Content` — all responses should return a body for debuggability
- `200` for errors — never return `{ "error": true }` with HTTP 200

---

## 4. Error Handling

All errors use **RFC 7807 Problem Details** with `Content-Type: application/problem+json`.

See `openapi/schemas/ProblemDetail.yaml` for the full schema.

Every error response MUST include:
- `type` — URI identifying the error class
- `title` — Short human-readable summary
- `status` — HTTP status code (integer)
- `detail` — Specific description of this occurrence
- `instance` — The request path
- `requestId` — Unique request ID for tracing (also returned as `X-Request-Id` header)

Field-level validation errors (400/422) MUST include the `errors[]` array.

**Error type URI convention:**
```
https://aegisroute.dev/errors/{error-slug}
```

Slugs use kebab-case and are registered in `openapi/schemas/ProblemDetail.yaml`.

---

## 5. Request ID

Every request is assigned a unique `requestId` (ULID format, prefix `req_`).

- The backend assigns `requestId` at the earliest middleware stage.
- `requestId` is returned in:
  - The `X-Request-Id` response header
  - The `requestId` field of every `ProblemDetail` error response
  - The `meta.requestId` field of successful list/creation responses
- Clients should log `requestId` and include it in support requests.

---

## 6. Pagination

List endpoints that may return large result sets use **page-based pagination**.

**Request parameters:**
```
?page=1&limit=20
```

**Response shape:**
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 47,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

**Conventions:**
- `page` is 1-indexed; `page=0` returns `400`.
- Default `limit` is `20`; maximum is `100`.
- `total` reflects the count after applied filters.
- Do not use cursor-based pagination in v1; it may be introduced in v2 for
  high-volume alert feeds.

---

## 7. Filtering

Filters are expressed as query parameters on list endpoints.

**Conventions:**
- Use exact-match parameters by default: `?severity=critical`
- Use `[]` suffix for multi-value (OR semantics): `?severity[]=high&severity[]=critical`
  *(future v2 feature; not implemented in v1)*
- Date range filters use `from` / `to` suffixes: `?from=2025-07-01T00:00:00Z`
  *(future feature)*
- Unrecognised filter parameters should be ignored, not rejected, to avoid
  breaking clients on API additions.

---

## 8. Authentication Flow

```
Client                        AegisRoute API
  |                                |
  |-- POST /auth/token ----------->|  (Auth service, not in this spec)
  |<-- { token, expiresAt } -------|
  |                                |
  |-- POST /alerts                 |
  |   Authorization: Bearer <JWT>  |
  |------------------------------> |
  |                                |-- Verify JWT signature
  |                                |-- Check scope: alerts:write
  |<-- 201 Created ----------------|
```

**Token validation requirements (for backend implementation):**
- Verify JWT signature against configured public key
- Validate `exp` claim (reject expired tokens)
- Validate `scope` claim contains required scope
- On failure: return `401 Unauthorized` with `ProblemDetail`

**Public endpoints (no auth required):**
`POST /routes`, `GET /routes/:id`, `GET /scores/segment/:id`, `GET /weather`, `GET /health`

---

## 9. Rate Limiting

| Endpoint group | Limit |
|---|---|
| `POST /routes` | 60 req/min per IP |
| `GET /routes/:id` | 120 req/min per IP |
| `GET /scores/segment/:id` | 120 req/min per IP |
| `GET /weather` | 60 req/min per IP |
| `POST /alerts` | 30 req/min per authenticated token |
| `GET /alerts` | 60 req/min per authenticated token |
| `PUT /alerts/:id/acknowledge` | 30 req/min per authenticated token |

Rate limit headers returned on every response:
```
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 45
X-RateLimit-Reset: 2025-07-15T08:31:00Z
```

On 429, also include:
```
Retry-After: 15
```

---

## 10. Response Envelope

**Successful single-resource responses:**
```json
{
  "data": { ... }
}
```

**Successful list responses:**
```json
{
  "data": [ ... ],
  "pagination": { ... }
}
```

**Successful creation responses:**
```json
{
  "data": { ... },
  "meta": {
    "requestId": "req_...",
    "computedAt": "2025-07-15T08:30:05Z"
  }
}
```

**Error responses:** (no envelope; RFC 7807 is the direct response body)
```json
{
  "type": "https://aegisroute.dev/errors/...",
  "title": "...",
  "status": 400,
  ...
}
```

---

## 11. Date & Time

- All datetimes are **ISO 8601** format with explicit UTC offset (`Z` or `+00:00`).
- All datetimes in responses are **UTC**.
- Clients may send datetimes in any timezone; the API normalises to UTC internally.
- Unix timestamps are never used in the public API.

```
✓  "2025-07-15T08:30:00Z"
✓  "2025-07-15T08:30:00+00:00"
✗  1752571800
✗  "15/07/2025 08:30"
```

---

## 12. Future Extensibility

The following capabilities are intentionally designed for in the v1 contracts
but not yet implemented:

| Feature | Design provisions |
|---|---|
| WebSocket alert feed | `AlertDTO` fields are stable; subscribe endpoint can be added |
| Score caching layer | `FloodScore.computedAt` and `ShadeScore.computedAt` enable staleness detection |
| Mobile app | All DTOs are JSON; no HTML or server-rendered content |
| Municipal dashboard | `AlertDTO.createdBy` and acknowledgement metadata support multi-operator audit |
| External provider swap | Adapter pattern (ADR-003) means provider changes are non-breaking to the API |
| Alert subscriptions | `AlertDTO.segmentId` and `severity` support future subscription filters |
| Live reranking | `RouteResult.computedAt` allows clients to detect stale routes and trigger recomputation |
