#!/usr/bin/env node
/**
 * Puts React Scan's browser bundle in `.helm/vendor/` for `npm run dev:scan` (see src/components/dev/ReactScanScript.tsx).
 *
 * Why not a devDependency: react-scan 0.5.7 depends on `react-doctor` and `react-grab` at `latest` (unpinned) and
 * pulls in about 86 packages (oxlint, oxc-parser, an Astro compiler), none of which the browser bundle uses. The
 * bundle, `dist/auto.global.js`, is self-contained, so this fetches only the pinned tarball with `npm pack`, which
 * checks it against the registry's integrity hash, and keeps that one file. Nothing is added to package-lock.json.
 *
 * Idempotent: does nothing when the file is already there. Bump VERSION (here and in ReactScanScript.tsx) to update.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const VERSION = '0.5.7';
const BUNDLE = join(process.cwd(), '.helm', 'vendor', `react-scan-${VERSION}`, 'auto.global.js');

if (!existsSync(BUNDLE)) {
  const work = mkdtempSync(join(tmpdir(), 'react-scan-'));
  try {
    const tarball = execFileSync('npm', ['pack', `react-scan@${VERSION}`, '--silent', '--pack-destination', work], {
      encoding: 'utf8',
    })
      .trim()
      .split('\n')
      .pop();
    execFileSync('tar', ['xzf', join(work, tarball), '-C', work, 'package/dist/auto.global.js']);
    mkdirSync(dirname(BUNDLE), { recursive: true });
    copyFileSync(join(work, 'package/dist/auto.global.js'), BUNDLE);
    console.log(`react-scan ${VERSION}: ${BUNDLE}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
