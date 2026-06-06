# ADR-001: Use PostGIS for Geospatial Data Storage

**Status:** Accepted
**Date:** 2025-07-15
**Deciders:** AegisRoute Engineering Team

---

## Context

AegisRoute requires persistent storage of geographic route segments, coordinate
data, flood-prone zones, and spatial queries such as:

- Bounding box lookups for segments within a geographic area
- Proximity queries (segments within N metres of a coordinate)
- Spatial joins between flood zones and route segments
- Efficient geometry storage for LineString and Polygon types

The system uses PostgreSQL as its primary relational database. A decision was
required on how to handle geospatial data: whether to store raw coordinates
as numeric columns, use a purpose-built geospatial database, or extend
PostgreSQL with a spatial extension.

---

## Decision

We will use **PostGIS** as the geospatial extension for PostgreSQL.

Route geometry, flood zone polygons, and segment coordinates will be stored
as PostGIS `geometry` types. Spatial queries (ST_Within, ST_DWithin,
ST_Intersects, ST_Length) will be executed at the database layer rather
than in application code.

---

## Consequences

### Positive
- Spatial queries (proximity, containment, intersection) are executed natively
  in the database with spatial index support (GIST indexes), avoiding expensive
  application-layer geometry processing.
- PostGIS is the industry standard for PostgreSQL geospatial work; extensive
  documentation and community support are available.
- Eliminates the need for a separate geospatial service or database engine.
- WGS-84 coordinate handling is built in; no manual projection management.
- Integrates cleanly with existing PostgreSQL tooling (migrations, backups,
  connection pooling).

### Negative / Trade-offs
- PostGIS adds operational complexity to the database: the extension must be
  enabled per database and maintained across upgrades.
- Team members unfamiliar with PostGIS spatial SQL (ST_* functions) face a
  learning curve.
- Docker/cloud setup requires a PostGIS-enabled PostgreSQL image rather than
  the standard image.

### Neutral / Notes
- Dev B (infrastructure) is responsible for enabling the PostGIS extension in
  migrations and ensuring the correct Docker image (`postgis/postgis`) is used.
- Geometry columns should use SRID 4326 (WGS-84) throughout the system.

---

## Alternatives Considered

### Option A: Store coordinates as numeric lat/lng columns
**Description:** Store geometry as plain `DOUBLE PRECISION lat, lng` column
pairs; perform distance/area calculations in application code using libraries
such as `turf.js`.
**Why rejected:** Application-layer spatial queries do not scale; no spatial
indexing; complex polygon operations would require significant custom code;
poor performance on large datasets.

### Option B: Dedicated geospatial database (e.g. MongoDB with geospatial indexes)
**Description:** Use MongoDB's 2dsphere indexes and GeoJSON-native storage as
the primary data store.
**Why rejected:** Introduces a second database technology alongside PostgreSQL;
increases operational complexity; sacrifices relational integrity for geospatial
features already available via PostGIS.

### Option C: External geospatial service (e.g. Mapbox Datasets API)
**Description:** Delegate all geometry storage and spatial queries to an
external managed service.
**Why rejected:** Introduces external dependency for core data operations;
adds latency to every spatial query; ongoing cost at scale; data residency
concerns for municipal authority deployments.

---

## References
- [PostGIS Documentation](https://postgis.net/documentation/)
- [PostgreSQL GIST Index Documentation](https://www.postgresql.org/docs/current/gist.html)
