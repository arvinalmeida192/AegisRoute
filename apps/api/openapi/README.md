# apps/api/openapi

This directory contains the **bundled** OpenAPI spec for runtime use.

## Source of truth

The **canonical spec** lives at:
```
openapi/aegisroute.openapi.yaml   (modular, with $refs)
```

**Do not edit files in this directory by hand.**

## How this directory is populated

The CI pipeline bundles the canonical spec into a single resolved JSON file:
```bash
npx @redocly/cli bundle openapi/aegisroute.openapi.yaml \
  --output apps/api/openapi/aegisroute.bundled.json
```

This resolves all `$ref` pointers into a single self-contained document
suitable for use by runtime validation middleware.

## Usage

The backend request validation middleware loads:
```
apps/api/openapi/aegisroute.bundled.json
```

This file is generated at build time and committed to version control so
that the backend is never dependent on the bundler at runtime.

## Regenerating

```bash
# From the repo root
npm run openapi:bundle
# or
npx @redocly/cli bundle openapi/aegisroute.openapi.yaml \
  --output apps/api/openapi/aegisroute.bundled.json
```
