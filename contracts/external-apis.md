# AegisRoute — External API Integration Contracts

> **Scope:** This document defines the integration contracts for all third-party
> APIs used by AegisRoute. It is implementation-agnostic: it specifies what
> each adapter must accept, what it must return (as AegisRoute DTOs), and how
> it must behave on failure. Adapters are owned by the backend developer.

---

## 1. Routing Providers

### 1.1 OSRM (Primary)

**Purpose:** Compute candidate route geometries and travel durations between
two coordinates.

**Endpoint:**
```
GET http://router.project-osrm.org/route/v1/driving/{lng1},{lat1};{lng2},{lat2}
    ?overview=full&geometries=geojson&steps=true&annotations=true
```

**Request Flow:**
1. Adapter receives `RouteRequest` (origin, destination, mode, datetime)
2. Adapter calls OSRM with origin/destination as `lng,lat` pairs (GeoJSON order)
3. OSRM returns one or more route legs with GeoJSON geometry and duration/distance

**Expected Normalised Response:** Array of `RouteResult` objects (sans FRS/SS —
scoring is applied by the scoring sidecar after geometry is returned)

**Key fields to extract:**
| OSRM field | AegisRoute mapping |
|---|---|
| `routes[n].duration` | `RouteResult.duration_s` |
| `routes[n].distance` | `RouteResult.distance_m` |
| `routes[n].geometry` | Decomposed into `RouteSegment.geometry` |
| `routes[n].legs[].steps[]` | Each step → one `RouteSegment` |

**Fallback Behaviour:**
- If OSRM is unreachable (timeout > 5s or non-2xx): retry once, then fall
  through to Google Directions adapter.
- If both fail: return `502 Bad Gateway` with
  `type: https://aegisroute.dev/errors/upstream-unavailable`.

---

### 1.2 Google Directions API (Fallback)

**Purpose:** Fallback routing provider when OSRM is unavailable.

**Endpoint:**
```
GET https://maps.googleapis.com/maps/api/directions/json
    ?origin={lat},{lng}&destination={lat},{lng}&mode=driving&key={API_KEY}
```

**Request Flow:**
1. Adapter receives same `RouteRequest` as OSRM adapter
2. Translates to Google Directions format (`lat,lng` order, comma-separated)
3. Response is normalised to the same `RouteResult` structure as OSRM output

**Key differences from OSRM:**
- Google returns encoded polyline (`overview_polyline.points`); adapter must
  decode to GeoJSON LineString coordinates
- Geometry must be split into segments by `legs[].steps[]`
- Durations are in the `legs[].duration.value` field (seconds)

**Fallback Behaviour:**
- Used only when OSRM fails. If Google also fails: `502 Bad Gateway`.
- Do not use Google Directions as primary to avoid API cost escalation.

---

## 2. Weather Provider

### 2.1 OpenWeatherMap (Primary)

**Purpose:** Fetch real-time weather conditions (rainfall, temperature,
humidity) for route scoring.

**Endpoint:**
```
GET https://api.openweathermap.org/data/2.5/weather
    ?lat={lat}&lon={lng}&appid={API_KEY}&units=metric
```

**Request Flow:**
1. Adapter receives a `LatLng` coordinate
2. Calls OpenWeatherMap with `lat`, `lon`, `units=metric`
3. Response is normalised to `WeatherDTO`

**Normalisation mapping:**
| OWM field | WeatherDTO field |
|---|---|
| `rain["1h"]` (or `0` if absent) | `rainfall_mm_h` |
| `main.humidity` | `humidity_pct` |
| `main.temp` | `temperature_c` |
| `wind.speed * 3.6` (m/s → km/h) | `wind_speed_kmh` |
| `wind.deg` | `wind_direction_deg` |
| `clouds.all` | `cloud_coverage_pct` |
| `visibility` | `visibility_m` |
| `weather[0].description` | `condition` |
| response timestamp | `fetched_at` |

**Caching:** Weather responses are cached in Redis for 5 minutes per
`{lat_rounded_2dp}_{lng_rounded_2dp}` key.

**Fallback Behaviour:**
- On 429 (rate limit): return stale cache if available; otherwise `502`.
- On 5xx or timeout: return stale cache if available (up to 15 min stale);
  log degraded state; do not fail route computation if cached data exists.
- Cache miss + provider failure: `502 Bad Gateway`.

---

## 3. Elevation Provider

### 3.1 OpenTopoData

**Purpose:** Fetch elevation data for route segments to support FRS
calculation (low elevation = higher flood risk).

**Endpoint:**
```
GET https://api.opentopodata.org/v1/srtm90m
    ?locations={lat1},{lng1}|{lat2},{lng2}|...
```

**Request Flow:**
1. Adapter batches segment start/end coordinates (max 100 per request)
2. Calls OpenTopoData with pipe-delimited coordinate list
3. Maps elevations back to segment IDs

**Normalisation mapping:**
| OTD field | RouteSegment mapping |
|---|---|
| `results[n].elevation` | `segment.elevation.start_m` or `.end_m` |

**Fallback Behaviour:**
- On failure: set `segment.elevation = null`; FRS computation proceeds
  without elevation factor (scoring sidecar must handle null elevation).
- Elevation data is optional for routing; do not block route computation.

---

## 4. Map Data Provider

### 4.1 Overpass API (OpenStreetMap)

**Purpose:** Fetch supplementary map feature data — drainage infrastructure,
tree canopy tags, flood-prone zone designations — for segment enrichment.

**Endpoint:**
```
POST https://overpass-api.de/api/interpreter
Content-Type: application/x-www-form-urlencoded
data=[out:json][timeout:25]; ... Overpass QL query ...
```

**Request Flow:**
1. Adapter constructs an Overpass QL bounding box query for the route area
2. Extracts relevant OSM tags: `natural=water`, `flood_prone=yes`,
   `natural=tree_row`, `landuse=residential`, etc.
3. Maps OSM features to `RouteSegment.tags[]`

**Fallback Behaviour:**
- On timeout or failure: skip tag enrichment; return segments with empty
  `tags` array.
- Overpass data is supplementary; do not block route computation on failure.
- Apply 1-hour cache per bounding box to avoid hammering the public instance.

---

## 5. Geocoding Provider

### 5.1 Nominatim (OpenStreetMap)

**Purpose:** Resolve human-readable place names to coordinates (forward
geocoding) for future UI search features.

**Endpoint:**
```
GET https://nominatim.openstreetmap.org/search
    ?q={query}&format=jsonv2&limit=5&addressdetails=1
```

**Usage Policy:**
- Maximum 1 request/second per Nominatim's usage policy.
- Set `User-Agent` header to `AegisRoute/1.0 (engineering@aegisroute.dev)`.
- Cache geocoding results for 24 hours per query string.

**Normalised response:**
```json
{
  "results": [
    {
      "displayName": "Anna Salai, Chennai, Tamil Nadu, India",
      "lat": 13.0827,
      "lng": 80.2707,
      "boundingBox": { "sw": {...}, "ne": {...} }
    }
  ]
}
```

**Fallback Behaviour:**
- On failure: return empty results array; do not surface error to end user
  for optional geocoding features.

---

## 6. Notification Provider

### 6.1 SendGrid

**Purpose:** Dispatch email notifications to municipal authority subscribers
when critical alerts are created.

**Endpoint:**
```
POST https://api.sendgrid.com/v3/mail/send
Authorization: Bearer {SENDGRID_API_KEY}
Content-Type: application/json
```

**Request Flow:**
1. Alert creation triggers notification dispatch (async, non-blocking)
2. Adapter translates `AlertDTO` into a SendGrid `mail/send` payload
3. SendGrid dispatches to configured authority recipient list

**Required payload fields:**
```json
{
  "to": [{ "email": "authority@example.gov" }],
  "from": { "email": "alerts@aegisroute.dev", "name": "AegisRoute Alerts" },
  "subject": "[CRITICAL] Flood Alert — {segmentName}",
  "content": [{ "type": "text/html", "value": "...alert detail HTML..." }],
  "custom_args": {
    "alertId": "{AlertDTO.id}",
    "segmentId": "{AlertDTO.segmentId}"
  }
}
```

**Fallback Behaviour:**
- On SendGrid failure: log error, queue for retry (max 3 attempts, 5-minute
  backoff); do not fail the `POST /alerts` response.
- Alert creation returns `201` regardless of notification dispatch status.
- Notification delivery status is tracked separately from alert status.

---

## 7. Common Adapter Requirements

All external API adapters MUST:

1. **Timeout:** Set a request timeout (recommended: 5s for routing/weather,
   10s for Overpass, 3s for SendGrid).
2. **Retry:** Retry idempotent requests once on network error or 5xx.
3. **Normalise errors:** Map provider error codes to `ProblemDetail` types
   defined in `openapi/schemas/ProblemDetail.yaml`.
4. **Log:** Log provider name, HTTP status, and latency for every request
   (structured logging).
5. **Never expose raw provider responses** to the API layer. Always return
   AegisRoute DTOs.
6. **Never embed API keys** in code. Keys must be supplied via environment
   variables.
