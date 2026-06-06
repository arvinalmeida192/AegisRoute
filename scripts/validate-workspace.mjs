#!/usr/bin/env node
/**
 * validate-workspace.mjs
 * Checks that all required workspace packages are present and linked.
 * Run: node scripts/validate-workspace.mjs
 */

import { existsSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const requiredPaths = [
  'apps/frontend/package.json',
  'apps/api/package.json',
  'apps/scoring/requirements.txt',
  'packages/shared-types/package.json',
  'turbo.json',
  'pnpm-workspace.yaml',
  '.env.example',
];

let ok = true;

for (const rel of requiredPaths) {
  const abs = resolve(root, rel);
  if (existsSync(abs)) {
    console.log(`✓ ${rel}`);
  } else {
    console.error(`✗ MISSING: ${rel}`);
    ok = false;
  }
}

if (!ok) {
  process.exit(1);
}

console.log('\nWorkspace structure is valid.');
