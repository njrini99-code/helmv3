#!/usr/bin/env node
/**
 * `npm run typecheck:fast`: `tsgo --noEmit -p tsconfig.json` through the machine-wide gate queue (both slots), skipped
 * when nothing it reads has changed since its last clean run in this checkout.
 *
 *   npm run typecheck:fast                         check, or say "nothing changed" and exit 0
 *   HELM_TYPECHECK_FORCE=1 npm run typecheck:fast  always check
 *
 * Why: on 2026-12-03 six worktrees ran it 143 times in a day, one of them 80 times, mostly minutes apart with nothing
 * changed. Even then tsgo loads the whole program: about 2.7 GB for two seconds, beside other sessions' work
 * (docs/operations/GATES.md, "Memory").
 *
 * "Nothing changed" is a fingerprint of what the check reads: HEAD, every tracked change (`git diff HEAD`), every
 * untracked file's size and time, the installed packages (node_modules/.package-lock.json), next-env.d.ts and Next's
 * generated route types (.next/types, .next/dev/types), and the arguments. It is stored in
 * .helm/runtime/typecheck-fast.json only after a run that exits 0, and is the fingerprint from before that run: a file
 * edited during the check makes the next call check again.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const STAMP_PATH = join(ROOT, '.helm/runtime/typecheck-fast.json');

function mark(path) {
  try {
    const s = statSync(path);
    return `${s.size}:${Math.round(s.mtimeMs)}`;
  } catch {
    return '-';
  }
}

/** Every file under `dir` with its size and time, sorted, to a bounded depth. */
function tree(dir, depth = 10) {
  const out = [];
  const visit = (path, left) => {
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = join(path, e.name);
      if (e.isDirectory()) {
        if (left > 0) visit(full, left - 1);
      } else out.push(`${full.slice(dir.length)}=${mark(full)}`);
    }
  };
  visit(dir, depth);
  return out.sort();
}

/** The fingerprint of everything `tsgo --noEmit -p tsconfig.json` reads in `root`, plus the arguments. */
export function fingerprint(root = ROOT, args = []) {
  const git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 256 * 1024 * 1024 });
  const h = createHash('sha256');
  h.update(`args:${JSON.stringify(args)}\n`);
  h.update(git('rev-parse', 'HEAD'));
  h.update(git('diff', 'HEAD', '--binary'));
  for (const f of git('ls-files', '-o', '--exclude-standard', '-z').toString().split('\0').filter(Boolean).sort()) {
    h.update(`untracked:${f}=${mark(join(root, f))}\n`);
  }
  for (const f of ['node_modules/.package-lock.json', 'next-env.d.ts']) h.update(`${f}=${mark(join(root, f))}\n`);
  for (const d of ['.next/types', '.next/dev/types']) h.update(`${d}:${tree(join(root, d)).join(',')}\n`);
  return h.digest('hex');
}

/** Whether a stored stamp lets this call skip. Pure. */
export function canSkip({ stamp, fp, force }) {
  return !force && Boolean(stamp) && stamp.fingerprint === fp;
}

function readStamp() {
  try {
    return JSON.parse(readFileSync(STAMP_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function main() {
  const args = process.argv.slice(2);
  let fp = null;
  try {
    fp = fingerprint(ROOT, args);
  } catch (e) {
    console.error(`[typecheck] could not fingerprint the checkout (${e.message.split('\n')[0]}); checking.`);
  }
  const stamp = readStamp();
  if (fp && canSkip({ stamp, fp, force: process.env.HELM_TYPECHECK_FORCE === '1' })) {
    console.error(`[typecheck] nothing changed since the clean check at ${new Date(stamp.ts).toLocaleTimeString()}; skipped (HELM_TYPECHECK_FORCE=1 checks anyway).`);
    process.exit(0);
  }
  const r = spawnSync(
    process.execPath,
    [join(ROOT, 'scripts/serialize.mjs'), '--weight', '2', '--', join(ROOT, 'node_modules/@typescript/native/bin/tsc'), '--noEmit', '-p', 'tsconfig.json', ...args],
    { cwd: ROOT, stdio: 'inherit' },
  );
  const code = r.status ?? 1;
  if (code === 0 && fp) {
    mkdirSync(dirname(STAMP_PATH), { recursive: true });
    writeFileSync(STAMP_PATH, `${JSON.stringify({ fingerprint: fp, ts: Date.now() })}\n`);
  }
  process.exit(code);
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();
