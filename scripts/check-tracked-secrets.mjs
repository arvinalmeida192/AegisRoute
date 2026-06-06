#!/usr/bin/env node
/**
 * Fails if secret files appear to be git-tracked.
 * Run in CI: node scripts/check-tracked-secrets.mjs
 */
import { execSync } from 'node:child_process';

const patterns = [
  'configs/secrets/',
  'firebase-service-account.json',
  'firebase-adminsdk',
  '.env',
  'apps/frontend/.env',
];

let tracked = '';
try {
  tracked = execSync('git ls-files', { encoding: 'utf8' });
} catch {
  console.warn('check-tracked-secrets: not a git repo — skipping');
  process.exit(0);
}

const files = tracked.split('\n').filter(Boolean);
const violations = files.filter((f) =>
  patterns.some((p) => f.includes(p) || f.endsWith(p.replace(/\/$/, ''))),
);

if (violations.length > 0) {
  console.error('Tracked secret files detected:');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log('No tracked secret files found.');
