/**
 * Send a suggestion (CH-1913): the parts that are the same on both sides, kept out of the `'use server'` action
 * (data/suggestion.ts), which may export only async functions. The sheet is shell/SendSuggestion.tsx.
 *
 * Pure: no session, no network, no secrets. The action validates what the browser sends with these, and builds the
 * owner's email with `buildSuggestionEmail`.
 */

/** The longest suggestion kept. The field stops at the same length; the action refuses anything longer. */
export const SUGGESTION_MAX = 2000;
/** The counter shows from here, so it says something only near the limit. */
export const SUGGESTION_COUNT_FROM = 1800;
/** About five an hour for one person (owner brief, 2026-12-01). */
export const SUGGESTION_RATE = { maxAttempts: 5, windowMs: 60 * 60 * 1000 } as const;

export type SuggestionPlatform = 'ios-app' | 'ios-safari' | 'desktop' | 'other';

/** What the browser sends. Who sent it is never in here: the action reads that from the session. */
export interface SuggestionInput {
  text: string;
  /** The Bridge page (`pageForPath`): P001 to P017. */
  page: string;
  /** The route key (`routeForPath`), or null where no screen claims the address. */
  route: string | null;
  /** The signal layer's platform (`readSignalPlatform`). */
  platform: string;
}

export type SuggestionResult =
  | { ok: true }
  | { ok: false; reason: 'signed-out' | 'empty' | 'too-long' | 'rate-limited' | 'unavailable' };

/** The same patterns the Bridge's signal schema accepts (src/lib/admin/clubhouse/signal.ts). */
const PAGE = /^P\d{3}$/;
const ROUTE = /^\/golf(?:\/[\w.[\]-]+)*(?:\?[\w=&|-]+)?$/;
const PLATFORMS: readonly SuggestionPlatform[] = ['ios-app', 'ios-safari', 'desktop', 'other'];

/** The text as it is sent: trimmed. Empty or over the limit is for the caller to refuse. */
export function suggestionText(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

/** Where they were, as far as the browser can be believed: anything off-pattern reads as unknown, and the send goes on. */
export function suggestionPlace(input: { page?: unknown; route?: unknown; platform?: unknown }): {
  page: string | null;
  route: string | null;
  platform: SuggestionPlatform | null;
} {
  const page = typeof input.page === 'string' && PAGE.test(input.page) ? input.page : null;
  const route = typeof input.route === 'string' && input.route.length <= 120 && ROUTE.test(input.route) ? input.route : null;
  const platform = PLATFORMS.find((p) => p === input.platform) ?? null;
  return { page, route, platform };
}

/** How each platform reads in an owner's email (shared with Report a problem's, lib/report-problem-email.ts). */
export const PLATFORM_LABEL: Record<SuggestionPlatform, string> = {
  'ios-app': 'iOS app',
  'ios-safari': 'iOS Safari',
  desktop: 'Desktop',
  other: 'Other',
};

export interface SuggestionEmailInput {
  text: string;
  name: string;
  role: 'coach' | 'player';
  teamName: string | null;
  email: string | null;
  userId: string;
  page: string | null;
  route: string | null;
  platform: SuggestionPlatform | null;
  release: string | null;
  at: Date;
  /** Outside production the subject says which environment sent it, as the demo-request alert does. */
  envLabel?: string | null;
}

/** Every user-supplied value goes into the HTML through this. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** A header-safe one-liner: no line breaks or tabs (a name can't add a header), and not absurdly long. */
export function oneLine(value: string, max = 80): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** "2026-12-01 21:44 UTC". */
export function sentAtUtc(at: Date): string {
  return `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/**
 * The owner's email: `Suggestion from <Name> (<Coach|Player>, <Team>)`, then the suggestion and who sent it, where from,
 * on what and when. Plain text and simple HTML carry the same lines; the HTML escapes every value.
 */
export function buildSuggestionEmail(input: SuggestionEmailInput): { subject: string; text: string; html: string } {
  const name = oneLine(input.name) || 'Someone';
  const role = input.role === 'coach' ? 'Coach' : 'Player';
  const team = oneLine(input.teamName ?? '') || 'No team';
  const prefix = input.envLabel ? `[${oneLine(input.envLabel, 20)}] ` : '';
  const subject = `${prefix}Suggestion from ${name} (${role}, ${team})`;

  const screen = [input.page, input.route].filter(Boolean).join(' · ') || 'Unknown';
  const rows: [string, string][] = [
    ['From', name],
    ['Role', role],
    ['Team', team],
    ['Email', input.email ?? 'None on the account'],
    ['User id', input.userId],
    ['Screen', screen],
    ['Platform', input.platform ? PLATFORM_LABEL[input.platform] : 'Unknown'],
    ['Release', input.release || 'Not set'],
    ['Sent', sentAtUtc(input.at)],
  ];

  // Reply-To is the sender's account email (data/suggestion.ts); without one, a reply would reach nobody.
  const footer = input.email ? 'Reply to this email to answer them.' : 'Their account has no email, so a reply won’t reach them.';
  const text = [input.text, '', '--', ...rows.map(([k, v]) => `${k}: ${v}`), '', footer].join('\n');
  const html = [
    '<div style="font-family:-apple-system,system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1d1d1f">',
    `<p style="white-space:pre-wrap;margin:0 0 20px">${escapeHtml(input.text)}</p>`,
    '<table style="border-collapse:collapse;font-size:13px;color:#3a3a3c">',
    ...rows.map(([k, v]) => `<tr><td style="padding:2px 16px 2px 0;color:#6e6e73">${escapeHtml(k)}</td><td style="padding:2px 0">${escapeHtml(v)}</td></tr>`),
    '</table>',
    `<p style="margin:20px 0 0;font-size:13px;color:#6e6e73">${escapeHtml(footer)}</p>`,
    '</div>',
  ].join('');
  return { subject, text, html };
}
