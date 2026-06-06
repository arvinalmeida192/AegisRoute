# ADR-006: SDD Scope Boundary

## Status

Accepted (updated — Phase 5–8 removed from codebase)

## Context

AegisRoute SDD v1.0 defines a context-aware environmental navigation system: routing, FRS/SS scoring, and supporting infrastructure. Earlier implementation phases 5–8 added planetary, civilization, federation, and cognition domains that exceeded SDD v1.0 scope.

## Decision

1. **SDD-in scope (sole production profile):**
   - Route pipeline (OSRM/Google, enrichment, scoring sidecar, ranking)
   - Core REST endpoints (`/routes`, `/weather`, `/scores`, `/health`, `/geocode`, `/flood-zones`, `/auth`, `/user`)
   - Firebase authentication and Firestore personalization (saved places, recent searches)
   - PostGIS schema for SDD tables
   - Frontend route search, map overlays, mode selection, saved places

2. **Out of scope (removed, not gated):**
   - Planetary, civilization, diplomacy, simulation, federation routers/workers/panels
   - Phase 5–8 OpenAPI paths and scoring endpoints
   - Municipal alerts dashboard, SendGrid alert dispatch (not implemented in current codebase)
   - Feature flags `ENABLE_PHASE5_PLUS` and `ENABLE_EXTENDED_PERSISTENCE`

3. **Compliance reference:** All changes must trace to [AegisRoute_System_Design.pdf](../../../AegisRoute_System_Design.pdf) sections 1–12.

## Consequences

- Production deployments expose only the SDD golden path.
- Smaller attack surface, ops footprint, and CI surface area.
- Stabilization work focuses exclusively on SDD-in systems.
