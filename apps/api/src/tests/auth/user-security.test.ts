import { describe, expect, it } from 'vitest';

import { validateEnvironment, getCorsOrigins, requiresStrictSecurity } from '../../config/env.js';
import { sanitizeAddress, sanitizeLabel } from '../../utils/sanitize.js';
import { normalizeUserRole } from '../../types/user.js';

describe('sanitize utils', () => {
  it('sanitizes labels and removes angle brackets', () => {
    expect(sanitizeLabel('  Home <script>  ')).toBe('Home script');
  });

  it('rejects empty labels after sanitization', () => {
    expect(sanitizeLabel('   <>')).toBe('');
  });

  it('truncates long addresses', () => {
    expect(sanitizeAddress('a'.repeat(600)).length).toBe(500);
  });

  it('strips control characters from labels', () => {
    expect(sanitizeLabel('Home\u0000Office')).toBe('HomeOffice');
  });
});

describe('normalizeUserRole', () => {
  it('defaults unknown roles to user', () => {
    expect(normalizeUserRole('unknown')).toBe('user');
    expect(normalizeUserRole(undefined)).toBe('user');
    expect(normalizeUserRole(null)).toBe('user');
  });

  it('accepts valid admin roles', () => {
    expect(normalizeUserRole('system_admin')).toBe('system_admin');
    expect(normalizeUserRole('municipal_admin')).toBe('municipal_admin');
  });
});

describe('environment security', () => {
  it('forbids wildcard CORS in production', () => {
    const prevNodeEnv = process.env['NODE_ENV'];
    const prevCors = process.env['CORS_ORIGIN'];
    try {
      process.env['NODE_ENV'] = 'production';
      process.env['CORS_ORIGIN'] = '*';
      expect(getCorsOrigins()).toEqual([]);
      const result = validateEnvironment();
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes('CORS_ORIGIN'))).toBe(true);
    } finally {
      process.env['NODE_ENV'] = prevNodeEnv;
      if (prevCors === undefined) delete process.env['CORS_ORIGIN'];
      else process.env['CORS_ORIGIN'] = prevCors;
    }
  });

  it('forbids wildcard CORS in staging', () => {
    const prevNodeEnv = process.env['NODE_ENV'];
    const prevCors = process.env['CORS_ORIGIN'];
    try {
      process.env['NODE_ENV'] = 'staging';
      process.env['CORS_ORIGIN'] = '*';
      expect(requiresStrictSecurity()).toBe(true);
      expect(getCorsOrigins()).toEqual([]);
    } finally {
      process.env['NODE_ENV'] = prevNodeEnv;
      if (prevCors === undefined) delete process.env['CORS_ORIGIN'];
      else process.env['CORS_ORIGIN'] = prevCors;
    }
  });

  it('allows permissive CORS in development', () => {
    const prevNodeEnv = process.env['NODE_ENV'];
    const prevCors = process.env['CORS_ORIGIN'];
    try {
      process.env['NODE_ENV'] = 'development';
      delete process.env['CORS_ORIGIN'];
      expect(getCorsOrigins()).toBe(true);
    } finally {
      process.env['NODE_ENV'] = prevNodeEnv;
      if (prevCors === undefined) delete process.env['CORS_ORIGIN'];
      else process.env['CORS_ORIGIN'] = prevCors;
    }
  });

  it('requires Firebase config in production', () => {
    const prev = {
      NODE_ENV: process.env['NODE_ENV'],
      CORS_ORIGIN: process.env['CORS_ORIGIN'],
      DATABASE_URL: process.env['DATABASE_URL'],
      REDIS_URL: process.env['REDIS_URL'],
      FIREBASE_PROJECT_ID: process.env['FIREBASE_PROJECT_ID'],
    };
    try {
      process.env['NODE_ENV'] = 'production';
      process.env['CORS_ORIGIN'] = 'https://app.example.com';
      process.env['DATABASE_URL'] = 'postgresql://u:p@localhost/db';
      process.env['REDIS_URL'] = 'redis://localhost:6379';
      delete process.env['FIREBASE_PROJECT_ID'];
      delete process.env['FIREBASE_SERVICE_ACCOUNT_PATH'];
      const result = validateEnvironment();
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes('Firebase Admin'))).toBe(true);
    } finally {
      for (const [key, value] of Object.entries(prev)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
