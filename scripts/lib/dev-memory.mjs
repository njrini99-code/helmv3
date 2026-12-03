// Memory on a 16 GB laptop that several agent worktrees share, for `npm run dev` (scripts/dev.mjs).
//
// Measured 2026-12-03 (docs/operations/GATES.md, "Dev servers"): compiling ten Clubhouse fixture pages, `next dev
// --webpack` peaked at 8.4 GB for the whole process tree and `next dev --turbopack` at 6.6 GB, compiling faster; one
// forgotten webpack dev server reached 11 GB. Capping webpack's heap does not work: at 4 GB the first page ran out of heap.
// So dev runs Turbopack, which `npm run build` and production already use, and says which other servers are running.

import { isNextDev, parsePs } from '../dev-stop-idle.mjs';

/** The bundler flag for next dev: Turbopack unless the caller asked for one (`--webpack` or `--turbopack`). */
export function devBundlerArgs(args) {
  return args.some((a) => a === '--webpack' || a === '--turbopack' || a === '--turbo') ? [] : ['--turbopack'];
}

/**
 * The next dev servers in `ps -axo pid=,etime=,command=` output, other than `ownPid`, one per server: the next CLI
 * (`next dev`), not its `next-server` child. Uses dev-stop-idle.mjs's reading of ps, so the two agree on what a dev
 * server is.
 */
export function nextDevPids(psOutput, ownPid) {
  return parsePs(psOutput)
    .filter((r) => isNextDev(r.command) && !/next-server/.test(r.command) && r.pid !== ownPid)
    .map((r) => r.pid);
}

/** The warning `npm run dev` prints when other dev servers are already running. Pure, so the wording is testable. */
export function otherServersWarning(others) {
  if (others.length === 0) return null;
  const lines = others.map((o) => `[dev]   pid ${o.pid}  ${o.cwd ?? '(checkout unknown)'}`);
  return [
    `[dev] ${others.length} other next dev server(s) are already running on this machine:`,
    ...lines,
    '[dev] Each one can grow to several GB. Stop the ones nobody is using (kill <pid>, or npm run dev:stop-idle) before starting more.',
  ].join('\n');
}
