// Design-sync: stand-in for @sentry/nextjs. The app sets Sentry up in its own
// instrumentation files, which a design never loads, so these calls were no-ops
// already; this keeps the Sentry SDK out of the bundle. Covers every Sentry.* call
// the bundled modules make (track.ts, signal.ts, lib/error-logging.ts).
type Scope = { setTag: (k: string, v: unknown) => void; setExtra: (k: string, v: unknown) => void; setLevel: (l: unknown) => void; setContext: (k: string, v: unknown) => void; setFingerprint: (f: unknown) => void };
const scope: Scope = { setTag() {}, setExtra() {}, setLevel() {}, setContext() {}, setFingerprint() {} };
export type SeverityLevel = 'fatal' | 'error' | 'warning' | 'log' | 'info' | 'debug';
export function captureException(_e?: unknown, _hint?: unknown): string { return ''; }
export function addBreadcrumb(_b?: unknown): void {}
export function setTag(_k?: string, _v?: unknown): void {}
export function withScope<T>(fn: (s: Scope) => T): T { return fn(scope); }
export function getReplay(): undefined { return undefined; }
