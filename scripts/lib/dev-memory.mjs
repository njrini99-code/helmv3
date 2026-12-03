// Memory on a 16 GB laptop that several agent worktrees share, for `npm run dev` (scripts/dev.mjs).
//
// Measured 2026-12-03 (docs/operations/GATES.md, "Dev servers"): compiling ten Clubhouse fixture pages, `next dev
// --webpack` peaked at 8.4 GB for the whole process tree and `next dev --turbopack` at 6.6 GB, compiling faster; one
// forgotten webpack dev server reached 11 GB. Capping webpack's heap does not work: at 4 GB the first page ran out of heap.
// So dev runs Turbopack, which `npm run build` and production already use, stops servers nobody has used for an hour,
// and does not start a third beside two in use.

/** The bundler flag for next dev: Turbopack unless the caller asked for one (`--webpack` or `--turbopack`). */
export function devBundlerArgs(args) {
  return args.some((a) => a === '--webpack' || a === '--turbopack' || a === '--turbo') ? [] : ['--turbopack'];
}

/** Servers idle this long are stopped when `npm run dev` starts. */
export const DEV_IDLE_MS = 60 * 60 * 1000;
/** `npm run dev` does not start a third server beside two that are in use (HELM_DEV_FORCE=1 overrides). */
export const DEV_MAX_OTHERS = 2;

/**
 * What `npm run dev` does about the other servers (rows from dev-stop-idle.mjs's devServers): stop every idle one, and
 * refuse to start when `maxOthers` busy ones remain. A server is counted by its CLI row; its next-server child is
 * stopped with it. Pure.
 */
export function planDevStart(servers, { maxOthers = DEV_MAX_OTHERS, force = false } = {}) {
  const stop = servers.filter((s) => s.idle).map((s) => s.pid);
  const busy = servers.filter((s) => s.cli && !s.idle).map((s) => ({ pid: s.pid, cwd: s.cwd }));
  return { stop, busy, refuse: !force && busy.length >= maxOthers };
}

/** The warning `npm run dev` prints when other dev servers are already running. Pure, so the wording is testable. */
export function otherServersWarning(others, { refuse = false } = {}) {
  if (others.length === 0) return null;
  const lines = others.map((o) => `[dev]   pid ${o.pid}  ${o.cwd ?? '(checkout unknown)'}`);
  return [
    `[dev] ${others.length} other next dev server(s) are already running on this machine:`,
    ...lines,
    refuse
      ? `[dev] Each one is a 6-8 GB process on this laptop, so this one does not start beside ${others.length}. Stop one (kill <pid>), or HELM_DEV_FORCE=1 starts it anyway.`
      : '[dev] Each one is a 6-8 GB process on this laptop. Stop the ones nobody is using (kill <pid>, or npm run dev:stop-idle).',
  ].join('\n');
}
