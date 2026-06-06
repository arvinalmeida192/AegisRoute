# ADR-004: Use React 18 + Zustand for Frontend Architecture

**Status:** Accepted
**Date:** 2025-07-15
**Deciders:** AegisRoute Engineering Team

---

## Context

AegisRoute requires a frontend application that:

- Renders interactive route maps with real-time environmental overlays
- Manages complex shared state: active route, selected segments, alert feeds,
  weather overlays, user preferences
- Integrates with multiple real-time data sources (polling, future WebSocket)
- Must remain performant as state complexity grows (multi-route comparison,
  live score updates)
- Will support a future mobile app and authority dashboard as separate surfaces

A decision was required on the frontend framework and state management
strategy. Options included React with various state solutions, Vue, and
Svelte.

---

## Decision

We will use **React 18** with **Zustand** for state management, bundled
with **Vite**.

React 18 provides the component model, rendering primitives, and concurrent
features. Zustand manages all shared application state via lightweight,
composable stores. Vite provides fast HMR and build performance.

---

## Consequences

### Positive
- Zustand's API is minimal and explicit; stores are plain functions with no
  boilerplate, making state logic easy to read, test, and extend.
- Zustand avoids the prop-drilling problems of Context and the complexity of
  Redux; components subscribe only to the slices of state they need.
- React 18 Concurrent Features (Suspense, `useTransition`) allow expensive
  route rendering to be deferred without blocking the UI.
- Vite delivers sub-second HMR and fast production builds without complex
  webpack configuration.
- The combination is well-supported in the ecosystem; hiring and onboarding
  are straightforward.
- Zustand stores map cleanly onto AegisRoute's domain objects (route store,
  alert store, weather store), aligning with the OpenAPI DTO structure.

### Negative / Trade-offs
- Zustand has no built-in devtools comparable to Redux DevTools (though
  Zustand middleware can integrate with Redux DevTools).
- No opinionated data-fetching layer; caching and server-state must be
  handled separately (e.g. React Query or custom fetch hooks).
- React's rendering model requires careful memoisation (`useMemo`, `memo`)
  for performance-sensitive map components.

### Neutral / Notes
- The frontend connects to AegisRoute's REST API as defined in the OpenAPI
  spec; it does not have direct database or Redis access.
- Zustand store shapes should mirror the OpenAPI response DTOs to minimise
  transformation logic.
- For the authority dashboard phase, Zustand's multi-store model allows
  alert management state to be added without restructuring existing stores.

---

## Alternatives Considered

### Option A: React + Redux Toolkit
**Description:** Use Redux Toolkit for state management with slice-based
reducers and RTK Query for data fetching.
**Why rejected:** RTK adds significant boilerplate for a project of this
scope; RTK Query's caching model is powerful but over-engineered for
AegisRoute's primarily polling-based data flow; Zustand achieves the same
outcomes with less ceremony.

### Option B: Vue 3 + Pinia
**Description:** Use Vue 3 with the Composition API and Pinia for state.
**Why rejected:** React has a larger ecosystem of mapping libraries
(react-map-gl, Mapbox GL React) critical to AegisRoute's map rendering;
the wider team has stronger React expertise; no compelling advantage for
this use case.

### Option C: Svelte + SvelteKit
**Description:** Use Svelte's reactive primitives and SvelteKit for routing.
**Why rejected:** Smaller ecosystem for geospatial/map components; less
mature for complex state requirements; higher risk for a production system
requiring long-term maintainability.

### Option D: React + Context API only
**Description:** Use React's built-in Context and useReducer for all state.
**Why rejected:** Context re-renders all consumers on every state change;
acceptable for small trees but causes performance problems for the
frequently-updating route/score/alert state in AegisRoute.

---

## References
- [Zustand Documentation](https://docs.pmnd.rs/zustand/getting-started/introduction)
- [React 18 Concurrent Features](https://react.dev/blog/2022/03/29/react-v18)
- [Vite Documentation](https://vitejs.dev/)
