# ADR-001: Monorepo Tooling — pnpm + Turborepo

**Date:** 2024-07  
**Status:** Accepted

## Context

AegisRoute consists of a React frontend, Node.js API, and Python scoring sidecar that share types and must be developed, linted, tested, and built together.

## Decision

Use **pnpm workspaces** for package management and **Turborepo** for task orchestration.

## Rationale

- pnpm provides fast installs, strict dependency isolation, and workspace linking without hoisting pitfalls
- Turborepo provides deterministic task pipelines with remote caching, incrementally rebuilding only what changed
- Both tools have first-class monorepo support and wide adoption

## Alternatives Considered

- **nx** — More opinionated, heavier scaffolding; rejected for complexity overhead
- **yarn workspaces** — Less strict isolation; rejected
- **npm workspaces** — Slower, no remote cache; rejected

## Consequences

- All workspace commands run through `turbo` task graph
- Pipeline stages: `lint → typecheck → test → build`
- Cache stored per task hash, enabling incremental CI
