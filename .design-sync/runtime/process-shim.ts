// Design-sync: Next's client code reads process.env (Next's own browser build replaces
// those reads at compile time). This runs first in the bundle, so the reads find an
// empty env: no base path, no dev server, production behaviour.
const g = globalThis as unknown as { process?: { env: Record<string, string | undefined> } };
if (!g.process) g.process = { env: { NODE_ENV: 'production' } };
export {};
