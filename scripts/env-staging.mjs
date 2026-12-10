#!/usr/bin/env node
// `npm run env:staging`: make local development read staging (owner, 2026-12-09).
//
//   npm run env:staging            build .env.local for staging from .env.dev-prod.local
//   npm run env:staging -- --check report which database each local env file names; exit 1 if `next dev` would
//                                  reach production
//
// First run on a machine whose .env.local names production: that file (with .env.development.local over it, as
// `next dev` reads them) becomes .env.dev-prod.local, the set only `npm run dev:prod` loads. The originals are copied
// to ~/.helm-env-backups/<date>/ (mode 700, outside the repo) first, and .env.development.local, which would
// otherwise override .env.local in development, moves there if it names production.
//
// .env.local then gets staging's Supabase URL and keys (from the signed-in Supabase CLI, proved against staging's
// own API by scripts/clubhouse/audit/session.mjs) and every other key except those in DROP_FROM_STAGING
// (scripts/lib/env-files.mjs). Files are written mode 600 and run from the main checkout, which every worktree links.
// Only key names are printed, never values.
import { chmodSync, copyFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { repoRoot } from './lib/load-env-local.mjs';
import {
  buildStagingEnv, DEV_ENV_FILES, effectiveSupabaseUrl, namesProduction, PROD_ENV_FILE, PROD_REF, readEnvFile,
  serializeEnv, STAGING_REF,
} from './lib/env-files.mjs';

const ROOT = repoRoot();
const at = (f) => join(ROOT, f);
const label = (entries) => (!entries ? 'absent' : namesProduction(entries) ? 'PRODUCTION'
  : Object.values(entries).some((v) => String(v).includes(STAGING_REF)) ? 'staging' : 'no Supabase project');

function report() {
  for (const f of [...DEV_ENV_FILES, PROD_ENV_FILE, '.env.production.local']) console.log(`  ${f.padEnd(24)} ${label(readEnvFile(at(f)))}`);
  const { url, from } = effectiveSupabaseUrl(ROOT, {});
  const prod = url.includes(PROD_REF);
  console.log(`npm run dev reads ${prod ? 'PRODUCTION' : url.includes(STAGING_REF) ? 'staging' : 'no Supabase project'}${from ? ` (from ${from})` : ''}.`);
  return prod;
}

if (process.argv.includes('--check')) process.exit(report() ? 1 : 0);

const local = readEnvFile(at('.env.local'));
const devLocal = readEnvFile(at('.env.development.local'));
let prodSet = readEnvFile(at(PROD_ENV_FILE));

if (!prodSet || namesProduction(local) || namesProduction(devLocal)) {
  const backup = join(homedir(), '.helm-env-backups', new Date().toISOString().slice(0, 10));
  mkdirSync(backup, { recursive: true, mode: 0o700 });
  chmodSync(backup, 0o700);
  for (const f of ['.env.local', '.env.development.local', PROD_ENV_FILE]) {
    if (!existsSync(at(f))) continue;
    copyFileSync(at(f), join(backup, f));
    chmodSync(join(backup, f), 0o600);
  }
  console.log(`Backed up the current env files to ${backup}`);
  if (namesProduction(local) || namesProduction(devLocal)) {
    // What `next dev` reads today: .env.development.local over .env.local. That set, merged over any existing
    // production file, becomes the production file.
    prodSet = { ...(prodSet ?? {}), ...(namesProduction(local) ? local : {}), ...(namesProduction(devLocal) ? devLocal : {}) };
    writeFileSync(at(PROD_ENV_FILE), serializeEnv(prodSet, [
      'PRODUCTION. Loaded only by `npm run dev:prod`; Next never reads this file by itself.',
      `Written by npm run env:staging on ${new Date().toISOString()}.`,
    ]), { mode: 0o600 });
    chmodSync(at(PROD_ENV_FILE), 0o600);
    console.log(`Wrote ${PROD_ENV_FILE} (${Object.keys(prodSet).length} keys).`);
  }
  if (namesProduction(devLocal)) {
    renameSync(at('.env.development.local'), join(backup, '.env.development.local'));
    console.log(`Moved .env.development.local (it named production and overrides .env.local in dev) to ${backup}.`);
  }
}
if (!prodSet) {
  console.error(`No ${PROD_ENV_FILE} and no production .env.local to build it from: nothing to start from.`);
  process.exit(2);
}

const { stagingKeys } = await import('./clubhouse/audit/session.mjs');
let keys;
try {
  keys = await stagingKeys();
} catch (e) {
  console.error(e.message);
  process.exit(e.code ?? 2);
}
const { entries, dropped } = buildStagingEnv(prodSet, keys);
writeFileSync(at('.env.local'), serializeEnv(entries, [
  `STAGING (${STAGING_REF}). Local development reads this; \`npm run dev:prod\` adds ${PROD_ENV_FILE} on purpose.`,
  `Built by npm run env:staging on ${new Date().toISOString()}. Rebuild it with that command; do not paste production keys here.`,
]), { mode: 0o600 });
chmodSync(at('.env.local'), 0o600);
console.log(`Wrote .env.local for staging (${Object.keys(entries).length} keys).`);
console.log(`Left out (dev:prod still has them): ${dropped.join(', ') || 'none'}`);
process.exit(report() ? 1 : 0);
