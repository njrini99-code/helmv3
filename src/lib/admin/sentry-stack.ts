import 'server-only';
import { usableCredential } from '@/lib/admin/credential-shape.mjs';
import { redactFreeTextForStorage } from '@/lib/observability/redact-pii';

/**
 * Readable crash traces for the Bridge.
 *
 * A browser crash reaches the Bridge's own log (admin_events.stack_trace) with the stack the browser printed: frames in
 * minified chunks (`at t (…/_next/static/chunks/0abc.js:1:48213)`), because the Bridge copy is written on the phone before
 * Sentry has applied the source maps the build uploaded. Sentry applies them when it ingests the event, so the readable
 * trace is Sentry's. The Bridge row keeps that event's id (`sentryEventId`, from `logError` and the SDK-capture copies);
 * this reads the trace back by that id when the Bridge shows the row.
 *
 * Fail-soft: no id, no credential, a missing event or a slow answer leaves the stored stack as it was. It is read-only,
 * cached for an hour (an event never changes), and bounded (a few events per page, one fetch each, a short timeout).
 */

const API = 'https://sentry.io/api/0';
const TIMEOUT_MS = 4_000;
/** The most events one page resolves: an incident's newest few are what an operator reads. */
export const MAX_RESOLVED_PER_PAGE = 5;
const EVENT_ID = /^[0-9a-f]{32}$/;
/** The same budget the error ingest keeps for a stored stack. */
const STACK_MAX = 8_000;

/** A minified frame: a built chunk, where the function name is a letter or two and nothing reads as source. */
const BUILT_CHUNK = /\/_next\/static\/|\/chunks\/[0-9a-f]{6,}[^\s)]*\.js/;

/** True when the stored stack points into built chunks, so a source-mapped one is worth fetching. */
export function looksMinified(stack: string | null | undefined): boolean {
  return !!stack && BUILT_CHUNK.test(stack);
}

/** The Sentry event id a Bridge row kept, wherever its context was stored (a few levels deep at most). */
export function sentryEventIdOf(metadata: unknown, depth = 0): string | null {
  if (!metadata || typeof metadata !== 'object' || depth > 3) return null;
  const rec = metadata as Record<string, unknown>;
  const direct = rec.sentryEventId;
  if (typeof direct === 'string' && EVENT_ID.test(direct)) return direct;
  for (const value of Object.values(rec)) {
    const found = sentryEventIdOf(value, depth + 1);
    if (found) return found;
  }
  return null;
}

type Frame = {
  filename?: string | null;
  absPath?: string | null;
  function?: string | null;
  lineNo?: number | null;
  colNo?: number | null;
  inApp?: boolean | null;
};

/** A stack as text, newest first, one `at` line per frame, the way the browser prints it (and the Bridge's reports expect). */
export function stackTextFromFrames(message: string, frames: readonly Frame[] | undefined): string | null {
  if (!frames || frames.length === 0) return null;
  const lines = [...frames].reverse().map((frame) => {
    const where = [frame.filename ?? frame.absPath ?? '<anonymous>', frame.lineNo, frame.colNo].filter((p) => p !== undefined && p !== null).join(':');
    const name = frame.function && frame.function !== '?' ? frame.function : null;
    return `    at ${name ? `${name} (${where})` : where}${frame.inApp === false ? ' [library]' : ''}`;
  });
  return [`Error: ${message}`, ...lines].join('\n');
}

type SentryEvent = {
  title?: string;
  entries?: { type?: string; data?: { values?: { value?: string; stacktrace?: { frames?: Frame[] } }[] } }[];
};

/** The source-mapped stack of one Sentry event, or null for any reason it cannot be had. */
export async function fetchReadableStack(eventId: string): Promise<string | null> {
  if (!EVENT_ID.test(eventId)) return null;
  const token =
    usableCredential('sentry_auth_token', process.env.SENTRY_READ_TOKEN) ?? usableCredential('sentry_auth_token', process.env.SENTRY_AUTH_TOKEN);
  const org = usableCredential('sentry_slug', process.env.SENTRY_ORG);
  const project = usableCredential('sentry_slug', process.env.SENTRY_PROJECT);
  if (!token || !org || !project) return null;
  try {
    const res = await fetch(`${API}/projects/${org}/${project}/events/${eventId}/`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const event = (await res.json()) as SentryEvent;
    const exception = event.entries?.find((e) => e.type === 'exception')?.data?.values;
    const last = exception?.[exception.length - 1];
    const text = stackTextFromFrames(last?.value ?? event.title ?? 'Error', last?.stacktrace?.frames);
    // The exception's message can carry an email or a signed URL; the stored stack never does, so neither does this one.
    return text === null ? null : redactFreeTextForStorage(text, STACK_MAX);
  } catch {
    return null;
  }
}

type StackRow = { stack_trace?: string | null; metadata?: unknown };

/**
 * The rows with a source-mapped stack in place of a minified one, for the first few that have both a minified stack and a
 * Sentry id. Everything else, and every failure, is returned untouched.
 */
export async function withReadableStacks<T extends StackRow>(rows: readonly T[], fetchStack: (id: string) => Promise<string | null> = fetchReadableStack): Promise<T[]> {
  const wanted = rows
    .map((row, index) => ({ index, id: looksMinified(row.stack_trace) ? sentryEventIdOf(row.metadata) : null }))
    .filter((w): w is { index: number; id: string } => !!w.id)
    .slice(0, MAX_RESOLVED_PER_PAGE);
  if (wanted.length === 0) return [...rows];
  const resolved = await Promise.all(wanted.map((w) => fetchStack(w.id).catch(() => null)));
  const out = [...rows];
  wanted.forEach((w, i) => {
    const readable = resolved[i];
    if (readable) out[w.index] = { ...out[w.index]!, stack_trace: readable };
  });
  return out;
}
