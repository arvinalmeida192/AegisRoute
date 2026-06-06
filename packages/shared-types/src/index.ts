/**
 * @aegisroute/shared-types
 *
 * Shared TypeScript type definitions consumed by all packages.
 * Domain types (routes, scores, users) are added during API contract phase.
 */

// Re-export all types from sub-modules as they are added
// e.g. export * from './route';
//      export * from './score';

export type { ApiResponse, PaginatedResponse } from './common.js';
