# ADR-003: Use Adapter Pattern for External API Integrations

**Status:** Accepted
**Date:** 2025-07-15
**Deciders:** AegisRoute Engineering Team

---

## Context

AegisRoute depends on several third-party APIs for core functionality:

- **Routing:** OSRM (self-hosted) or Google Directions API
- **Weather:** OpenWeatherMap
- **Elevation:** OpenTopoData
- **Map data:** Overpass API (OpenStreetMap)
- **Geocoding:** Nominatim
- **Notifications:** SendGrid

These providers have heterogeneous response formats, authentication
mechanisms, rate limits, and failure modes. A design decision was required
on how to integrate them: call provider APIs directly from business logic,
or introduce an abstraction layer between providers and the application.

Additionally, the system must gracefully handle provider failures and
support swapping providers in future phases (e.g. Google Directions → OSRM,
OpenWeatherMap → WeatherAPI) without changes to core business logic.

---

## Decision

We will use the **Adapter Pattern** for all external API integrations.

Each external provider is wrapped in a dedicated adapter module that:
1. Accepts AegisRoute-internal request types as input
2. Translates inputs to the provider's API format
3. Calls the external API
4. Normalises the provider response into an AegisRoute DTO (e.g. `WeatherDTO`,
   `RouteResult`)
5. Handles provider-specific error codes and maps them to AegisRoute errors

Business logic calls the adapter interface; it never calls provider APIs
directly and never parses raw provider responses.

---

## Consequences

### Positive
- Providers can be swapped (or replaced with fallbacks) without touching
  business logic; only the adapter implementation changes.
- Each adapter has a single, well-defined responsibility and can be tested
  in isolation with mocked HTTP responses.
- Provider-specific retry logic, rate limit handling, and error translation
  are encapsulated within the adapter.
- The normalised DTO layer (e.g. `WeatherDTO`) is stable across provider
  changes; the OpenAPI contract remains valid regardless of which provider
  is active.
- Facilitates multi-provider fallback (e.g. OSRM primary → Google Directions
  fallback) within the adapter without exposing this complexity upstream.

### Negative / Trade-offs
- Each adapter is additional code to maintain; initially more work than
  calling provider APIs directly.
- The normalisation step may lose provider-specific fields that could be
  useful in future phases; DTOs must be designed with extensibility in mind.

### Neutral / Notes
- Adapter interfaces must mirror the AegisRoute OpenAPI DTOs documented in
  `openapi/schemas/`.
- The `contracts/external-apis.md` document specifies the expected normalised
  response contract for each adapter.
- Caching (Redis) should be applied at the adapter boundary, not inside
  business logic.

---

## Alternatives Considered

### Option A: Call provider APIs directly in business logic
**Description:** Service layers call OpenWeatherMap, OSRM, etc. directly,
parsing raw responses inline.
**Why rejected:** Business logic becomes tightly coupled to provider response
formats; swapping providers requires changes throughout the codebase; testing
requires live API credentials; error handling is duplicated across multiple
call sites.

### Option B: Single generic HTTP client wrapper
**Description:** Wrap all external calls in a generic HTTP client utility
without provider-specific normalisation.
**Why rejected:** Response normalisation still happens in business logic;
does not solve provider coupling; no clear place for provider-specific retry
or error handling logic.

### Option C: External API gateway (e.g. AWS API Gateway, Kong)
**Description:** Route all third-party calls through an external API gateway
that handles normalisation.
**Why rejected:** Overkill for the current scale; adds infrastructure
complexity; normalisation logic belongs in application code, not
infrastructure configuration.

---

## References
- [Adapter Pattern — Refactoring Guru](https://refactoring.guru/design-patterns/adapter)
- `contracts/external-apis.md` — AegisRoute external API contracts
