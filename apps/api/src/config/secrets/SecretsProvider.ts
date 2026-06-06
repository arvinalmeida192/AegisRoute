// Secrets provider interface — Vault with env fallback (SDD §10)

export interface SecretsProvider {
  readonly name: string;
  get(key: string): Promise<string | undefined>;
  loadAll(): Promise<Record<string, string>>;
}

const SECRET_KEYS = [
  'DATABASE_URL',
  'OPENWEATHER_API_KEY',
  'SENDGRID_API_KEY',
  'GOOGLE_MAPS_API_KEY',
] as const;

export type SecretKey = (typeof SECRET_KEYS)[number];

export { SECRET_KEYS };
