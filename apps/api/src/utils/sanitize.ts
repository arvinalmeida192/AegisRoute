const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

/** Strip control chars and trim user-facing labels. */
export function sanitizeLabel(value: string, maxLength = 120): string {
  return value
    .replace(CONTROL_CHARS, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeAddress(value: string, maxLength = 500): string {
  return value
    .replace(CONTROL_CHARS, '')
    .trim()
    .slice(0, maxLength);
}
