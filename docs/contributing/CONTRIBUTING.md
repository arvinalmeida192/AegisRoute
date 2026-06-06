# Contributing to AegisRoute

## Development Setup

```bash
nvm use
pnpm install
cp .env.example .env
```

---

## Branching

| Pattern | Use for |
|---------|---------|
| `feature/short-description` | New features |
| `hotfix/short-description` | Production bug fixes |
| `release/x.y.z` | Release candidates |

Branch names are validated by CI. Use lowercase, hyphens only.

---

## Commit Messages

We use [Conventional Commits](https://www.conventionalcommits.org/).

```
<type>[optional scope]: <description>

[optional body]

[optional footer]
```

### Types

| Type | When to use |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `chore` | Maintenance, dep bumps |
| `docs` | Documentation |
| `refactor` | Refactoring without feature/fix |
| `test` | Adding or updating tests |
| `ci` | CI/CD changes |
| `perf` | Performance improvements |

### Examples

```
feat(api): add route scoring endpoint
fix(frontend): correct map zoom on mobile
chore: bump pnpm to 9.5.0
docs: update local setup instructions
```

commitlint enforces this on every commit via Husky.

---

## Pre-commit Hooks

Husky runs automatically on `git commit`:

1. **lint-staged** — ESLint + Prettier on staged files
2. **commitlint** — validates commit message format

If a hook fails, fix the error and re-commit.

---

## Pull Requests

1. Fork or branch from `develop`
2. Follow the PR template
3. Ensure all CI checks pass
4. Request review from CODEOWNERS
5. Squash-merge after approval

---

## Scope Boundaries

AegisRoute is developed by parallel sessions with strict file ownership:

| Scope | Owner |
|-------|-------|
| Monorepo skeleton, CI/CD, tooling | Dev A |
| Database schema, infrastructure, Docker | Dev B |
| OpenAPI contracts, API routes, DTOs | Dev C |

**Do not create files outside your assigned scope.** See CODEOWNERS for ownership mapping.

---

## Code Standards

- **TypeScript strict** across all TS packages
- **No `any`** — use `unknown` + type narrowing
- **Named exports** preferred over default exports (except React components and pages)
- **Barrel files** — use `index.ts` to re-export from packages
- **Tests co-located** with source or in `tests/` directory at package root
