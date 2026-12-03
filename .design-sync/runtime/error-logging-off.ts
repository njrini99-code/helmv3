// Design-sync: stand-in for @/lib/error-logging (imported by clubhouse/lib/track.ts).
// In the app it posts error reports to /api/log-error; a design on claude.ai has no
// such endpoint and must send nothing, so a caught error is logged to the console only.
export function logError(error: unknown, _context?: unknown, _severity?: unknown): null {
  if (typeof console !== 'undefined') console.error(error);
  return null;
}
