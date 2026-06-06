// =============================================================
// apps/api/src/utils/compact.ts
// Strip undefined values for exactOptionalPropertyTypes safety
// =============================================================

/** Omit keys whose values are `undefined`. */
export function compact<T extends Record<string, unknown>>(obj: T): {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
} & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
} {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value;
  }
  return out as never;
}

/** Build optional tenant scope for service calls. */
export function tenantScope(tenantId?: string): { tenantId?: string } {
  return tenantId !== undefined ? { tenantId } : {};
}
