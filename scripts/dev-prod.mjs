#!/usr/bin/env node
// `npm run dev:prod`: `npm run dev` against the PRODUCTION database, on purpose (owner, 2026-12-09).
//
// Plain `npm run dev` reads staging (.env.local) and refuses to start against production. This loads
// .env.dev-prod.local from the main checkout into the dev server's environment, where it wins over every .env file
// Next reads, and sets HELM_DEV_PROD=1 so scripts/dev.mjs lets it start. Every argument passes through to it.
// Everything the server writes is real team data, and its email, push and AI keys are live.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { repoRoot } from './lib/load-env-local.mjs';
import { namesProduction, PROD_ENV_FILE, readEnvFile } from './lib/env-files.mjs';

const file = join(repoRoot(), PROD_ENV_FILE);
const prod = readEnvFile(file);
if (!prod) {
  console.error(`[dev:prod] ${file} is missing. \`npm run env:staging\` creates it from a production .env.local.`);
  process.exit(2);
}
if (!namesProduction(prod)) {
  console.error(`[dev:prod] ${PROD_ENV_FILE} does not name the production project; refusing to guess.`);
  process.exit(2);
}
console.log('[dev:prod] PRODUCTION database. Real team data, live email, push and AI keys.');
const r = spawnSync(process.execPath, [join(import.meta.dirname, 'dev.mjs'), ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, ...prod, HELM_DEV_PROD: '1' },
});
process.exit(r.status ?? 1);
