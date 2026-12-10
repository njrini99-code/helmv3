// Local env files: which database they point at, and how the staging default is built.
//
// Local development reads STAGING. `.env.local` holds staging's Supabase keys plus the keys that cannot reach a
// production system or a real person; the full production set lives in `.env.dev-prod.local`, which Next never
// loads by itself (it is not one of the names Next reads) and only `npm run dev:prod` passes to the dev server.
// `npm run env:staging` builds the first from the second. Owner, 2026-12-09.
//
// Nothing here prints a value: callers report key names only.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const STAGING_REF = 'ybmwektreyrwjscxlogv';
export const PROD_REF = 'qmnssrrolpinvwjjnufo';
export const STAGING_URL = `https://${STAGING_REF}.supabase.co`;
/** The full production set, loaded only by `npm run dev:prod`. */
export const PROD_ENV_FILE = '.env.dev-prod.local';

/** The files `next dev` reads, highest precedence first (a value already in process.env beats all of them). */
export const DEV_ENV_FILES = ['.env.development.local', '.env.local', '.env.development', '.env'];

/**
 * Keys left out of the staging `.env.local`: each one sends email or push to real people, writes to a production
 * store that staging does not own (the shared KV cache, Inngest), acts on an outside service with a production
 * token, signs in as a production account, or is Vercel's pulled runtime metadata. `npm run dev:prod` still has them.
 */
export const DROP_FROM_STAGING = [
  /^RESEND_/, /^OPS_DIGEST_/, /^GMAIL_SA_/, /^GMAIL_SEND_AS$/, // email
  /^VAPID_PRIVATE_KEY$/, /^VAPID_SUBJECT$/, // push (the public key alone sends nothing)
  /^KV_/, /^REDIS_URL$/, /^UPSTASH_/, /^INNGEST_/, // production stores and queues
  /^GITHUB_ISSUES_TOKEN$/, /^VERCEL_/, /^SENTRY_AUTH_TOKEN$/, /^SENTRY_READ_TOKEN$/, // outside services
  /^GOLFHELM_.*_(EMAIL|PASSWORD)$/, /_PASSWORD$/, // production accounts
];

/** Supabase keys the staging file sets itself; the production values never carry over. */
const SUPABASE_KEYS = /^(NEXT_PUBLIC_SUPABASE_|SUPABASE_)/;

export function readEnvFile(path) {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : null;
}

/** True when any value names the production project. */
export function namesProduction(entries) {
  return Object.values(entries ?? {}).some((v) => String(v).includes(PROD_REF));
}

/** The NEXT_PUBLIC_SUPABASE_URL `next dev` would use in `root`, and where it came from. */
export function effectiveSupabaseUrl(root, env = process.env) {
  if (env.NEXT_PUBLIC_SUPABASE_URL) return { url: env.NEXT_PUBLIC_SUPABASE_URL, from: 'the shell environment' };
  for (const f of DEV_ENV_FILES) {
    const entries = readEnvFile(join(root, f));
    if (entries?.NEXT_PUBLIC_SUPABASE_URL) return { url: entries.NEXT_PUBLIC_SUPABASE_URL, from: f };
  }
  return { url: '', from: null };
}

/**
 * The staging `.env.local` from the production set: every key not dropped, then staging's URL and keys in place of
 * every Supabase key. Throws if the result would still name production.
 */
export function buildStagingEnv(prodEntries, { pub, secret }) {
  if (!pub || !secret) throw new Error('staging keys are missing');
  const entries = {};
  const dropped = [];
  for (const [k, v] of Object.entries(prodEntries)) {
    if (SUPABASE_KEYS.test(k)) continue;
    if (DROP_FROM_STAGING.some((re) => re.test(k))) { dropped.push(k); continue; }
    entries[k] = v;
  }
  Object.assign(entries, {
    NEXT_PUBLIC_SUPABASE_URL: STAGING_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: pub,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: pub,
    SUPABASE_URL: STAGING_URL,
    SUPABASE_ANON_KEY: pub,
    SUPABASE_SECRET_KEY: secret,
    SUPABASE_SERVICE_ROLE_KEY: secret,
  });
  const leaks = Object.entries(entries).filter(([, v]) => String(v).includes(PROD_REF)).map(([k]) => k);
  if (leaks.length) throw new Error(`refusing: these keys would still name production: ${leaks.join(', ')}`);
  return { entries, dropped: dropped.sort() };
}

/**
 * KEY="value" lines. Throws, naming the keys, when a value would not read back identically (Node's parseEnv reads
 * these files the same way Next's loader does; measured on the real files 2026-12-09).
 */
export function serializeEnv(entries, header = []) {
  const lines = header.map((h) => `# ${h}`);
  for (const [k, v] of Object.entries(entries)) lines.push(`${k}="${String(v).replace(/\n/g, '\\n')}"`);
  const text = `${lines.join('\n')}\n`;
  const back = parseEnv(text);
  const bad = Object.keys(entries).filter((k) => back[k] !== String(entries[k]));
  if (bad.length) throw new Error(`refusing: these values would not read back unchanged: ${bad.join(', ')}`);
  return text;
}
