# SDD v1.0 Compliance Checklist

Reference: [AegisRoute_System_Design.pdf](../../AegisRoute_System_Design.pdf)  
Production profile: SDD core only (Phase 5–8 code removed)

| SDD § | Requirement | Evidence | Status |
|-------|-------------|----------|--------|
| §5 | Graceful degradation | `RoutePipeline.ts`, `degraded` meta | OK |
| §6 | Core DB tables | `0002_core_tables.sql`, repositories | OK |
| §6 | flood_zones PostGIS | `FloodZoneService.ts`, import CLI | OK |
| §7 | FRS formula | `apps/scoring/app/scoring/frs.py` | OK |
| §7 | SS formula (urban-aware B_eff) | `ss.py` (0.45·C + 0.55·max(B, D_struct)), `shadowAnalysis.ts`, enhanced Overpass | OK |
| §7 | Composite ranker | `Aggregator.ts`, `Ranker.ts` | OK |
| §8 | OSRM/Google | `FallbackRouteProvider` | OK |
| §8 | Weather OWM/Meteo | `weather-provider.factory.ts` | OK |
| §8 | OpenTopo/Overpass | adapters | OK |
| §9 | 6 REST endpoints | routers + `contract.integration.test.ts` | OK |
| §9 | Dual FRS scale | `mappers.ts`, `sddContracts.ts` | OK |
| §9.1 | RFC7807 | `problemJson.ts` | OK |
| §10 | Vault secrets | `config/secrets/` | OK |
| §11 | Redis cache + SWR | `CacheService`, `CacheManager` | OK |
| §11 | Spatial GIST indexes | `0003_indexes.sql` | OK |
| §12 | docker-compose stack | `docker-compose.yml` | OK |
| §12 | CI gates | `.github/workflows/ci.yml` | OK |

## Verification commands

```bash
pnpm --filter @aegisroute/api test -- src/tests/sdd/
pnpm --filter @aegisroute/api test -- src/tests/utils/tierMapper.test.ts
./scripts/db/verify-flood-gis.sh
./scripts/smoke/sdd-golden-path.sh
CONCURRENCY=50 node scripts/load-test/sdd-concurrency.mjs
```

## ADR-006

Phase 5–8 experimental systems were removed from the repository. See [ADR-006](./adr/ADR-006-sdd-scope-boundary.md).
