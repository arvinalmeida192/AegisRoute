# ADR-002: Adopt OpenAPI-First Design

**Status:** Accepted
**Date:** 2025-07-15
**Deciders:** AegisRoute Engineering Team

---

## Context

AegisRoute is being built by multiple parallel development tracks (frontend,
backend API, scoring sidecar) that must integrate without tight coupling.
A decision was required on the canonical source of truth for API contracts:
whether to derive documentation from running code (code-first), define
contracts independently before implementation (contract-first/OpenAPI-first),
or use no formal contract at all.

The system must also:
- Support auto-generated Swagger UI documentation
- Enable frontend and backend teams to develop in parallel
- Validate request/response payloads at runtime
- Support future mobile clients and third-party integrations

---

## Decision

We will adopt an **OpenAPI-first** design approach.

The OpenAPI 3.1 specification in `openapi/aegisroute.openapi.yaml` is the
canonical, authoritative source of truth for all API contracts. Backend
implementations must conform to the spec; the spec does not derive from
implementations.

All schema definitions, request/response structures, and error contracts are
authored in the OpenAPI spec before backend route handlers are written. Frontend
development may begin against the spec (via mock servers) before the backend
is complete.

---

## Consequences

### Positive
- Frontend and backend teams can develop in parallel using the spec as a
  shared interface contract; no blocking dependencies.
- The OpenAPI spec is machine-readable: it drives Swagger UI, request
  validation middleware, client SDK generation, and contract testing.
- API contracts are versioned alongside code in the repository; changes are
  reviewable and auditable.
- New team members and external integrators have a self-documenting,
  interactive API reference from day one.
- Enables contract testing: backend implementations can be validated against
  the spec automatically in CI.

### Negative / Trade-offs
- The spec must be kept in sync with the implementation; drift between spec
  and code is a risk if not enforced by CI validation.
- Spec authoring has an upfront time cost before implementation begins.
- Changes to the API require updating the spec first, which adds a step to
  the development workflow.

### Neutral / Notes
- `apps/api/openapi/` mirrors spec files for runtime validation use by the
  backend; this is a reference copy, not a second source of truth.
- CI should include an OpenAPI validation step (e.g. `redocly lint`) to
  catch spec drift.

---

## Alternatives Considered

### Option A: Code-first (derive docs from Express routes)
**Description:** Use JSDoc annotations or decorators on Express handlers to
generate OpenAPI documentation automatically from code.
**Why rejected:** Documentation lags implementation; frontend cannot develop
against the spec until backend routes exist; generated specs are often
incomplete or inconsistent; spec is not a first-class design artefact.

### Option B: No formal contract (ad-hoc documentation)
**Description:** Document the API in a shared wiki or README without a
machine-readable schema.
**Why rejected:** Not machine-readable; cannot drive validation, mocking, or
SDK generation; difficult to keep up to date; unsuitable for parallel
development across multiple AI/human sessions.

### Option C: GraphQL schema-first
**Description:** Use GraphQL SDL as the contract definition language.
**Why rejected:** AegisRoute's routing and alerting model maps naturally to
REST resources; GraphQL adds unnecessary complexity for this use case; the
scoring sidecar and external integrations expect REST.

---

## References
- [OpenAPI Specification 3.1](https://spec.openapis.org/oas/v3.1.0)
- [Redocly OpenAPI Linting](https://redocly.com/docs/cli/)
