// Memory on a 16 GB laptop that several agent worktrees share, for `npm run dev` (scripts/dev.mjs).
//
// Measured 2026-12-03 (docs/operations/GATES.md, "Dev servers"): compiling ten Clubhouse fixture pages, `next dev
// --webpack` peaked at 8.4 GB for the whole process tree and `next dev --turbopack` at 6.6 GB, compiling faster; one
// forgotten webpack dev server reached 11 GB. Capping webpack's heap does not work: at 4 GB the first page ran out of heap.
// So dev runs Turbopack, which `npm run build` and production already use, stops servers nobody has used for an hour,
// and does not start beside another one in use on a 16 GB machine (two on a bigger one).
//
// Measured again 2026-12-03 (~/helm-audit-runs/2026-12-03-computer-health/ram-and-crashes.md): one Turbopack server
// went from 0.9 GB idle to 6.7 GB on its first Clubhouse pages, while a browser tab cost 0.5-1 GB. The laptop's
// WindowServer was killed by the watchdog under exactly this load (Nov 30 kernel panic, Dec 3 06:29), so on 16 GB a
// second dev server, or a new one under critical memory pressure, is refused.

/** The bundler flag for next dev: Turbopack unless the caller asked for one (`--webpack` or `--turbopack`). */
export function devBundlerArgs(args) {
  return args.some((a) => a === '--webpack' || a === '--turbopack' || a === '--turbo') ? [] : ['--turbopack'];
}

/** Servers idle this long are stopped when `npm run dev` starts. */
export const DEV_IDLE_MS = 60 * 60 * 1000;
/** On a machine bigger than 16 GB, `npm run dev` does not start a third server beside two in use (HELM_DEV_FORCE=1 overrides). */
export const DEV_MAX_OTHERS = 2;

/** Machines with this much memory or less get one dev server at a time. 20 GiB, so a 16 GB Mac is inside it. */
export const SMALL_MACHINE_BYTES = 20 * 1024 ** 3;

/** How many other busy dev servers `npm run dev` starts beside, from the machine's memory in bytes. Pure. */
export function devMaxOthers(totalBytes) {
  return Number.isFinite(totalBytes) && totalBytes > 0 && totalBytes <= SMALL_MACHINE_BYTES ? 1 : DEV_MAX_OTHERS;
}

/**
 * Whether the kernel's memory pressure level (1 normal, 2 warning, 4 critical: `kern.memorystatus_vm_pressure_level`)
 * keeps a new dev server from starting. Only critical does: its first page alone adds 4-6 GB. Pure.
 */
export function pressureRefuses(level, { force = false } = {}) {
  return !force && level >= 4;
}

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
      ? `[dev] Each one is a 6-8 GB process on this laptop, so this one does not start beside ${others.length === 1 ? 'it' : others.length}. Stop one (kill <pid>), or HELM_DEV_FORCE=1 starts it anyway.`
      : '[dev] Each one is a 6-8 GB process on this laptop. Stop the ones nobody is using (kill <pid>, or npm run dev:stop-idle).',
  ].join('\n');
}
