# Architecture Decision Records

This directory contains the Architecture Decision Records (ADRs) for AegisRoute.

ADRs capture significant design decisions, their rationale, and the
alternatives that were considered. They serve as a historical record and
onboarding resource.

---

## Index

| ADR | Title | Status |
|-----|-------|--------|
| [ADR-001](./ADR-001-postgis.md) | Use PostGIS for Geospatial Data Storage | Accepted |
| [ADR-002](./ADR-002-openapi-first.md) | Adopt OpenAPI-First Design | Accepted |
| [ADR-003](./ADR-003-adapter-pattern.md) | Use Adapter Pattern for External API Integrations | Accepted |
| [ADR-004](./ADR-004-react-zustand.md) | Use React 18 + Zustand for Frontend Architecture | Accepted |
| [ADR-005](./ADR-005-monorepo-tooling.md) | Monorepo Tooling — pnpm + Turborepo | Accepted |
| [ADR-006](./ADR-006-sdd-scope-boundary.md) | SDD Scope Boundary — Core vs Phase 5–8 | Accepted |

---

## Creating a New ADR

1. Copy `template.md` to `ADR-XXX-short-title.md`
2. Increment the ADR number sequentially (next is ADR-007)
3. Fill in all sections (Status, Context, Decision, Consequences, Alternatives)
4. Add a row to the index above
5. Submit as a pull request for team review

## ADR Lifecycle

- **Proposed** — Under discussion; not yet binding
- **Accepted** — Agreed and binding
- **Deprecated** — No longer applicable (state why)
- **Superseded** — Replaced by a later ADR (link the successor)
