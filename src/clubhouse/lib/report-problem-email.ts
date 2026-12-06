/**
 * Report a problem (CH-1912): the parts the sheet and the server action share, and the owner's email. Kept out of
 * lib/report-problem.ts (`'use client'`, Sentry) and data/report-problem.ts (`'use server'`, which may export only async
 * functions), so both can import them.
 *
 * Pure: no session, no network, no secrets. Players may be minors and the sheet promises "Never your name or email", so
 * the email carries what the Sentry report carries and no more: the words and steps with every email address masked, the
 * role, the screen, the platform and the opaque user id.
 */
import { maskEmails } from '@/lib/observability/redact-pii';
import { escapeHtml, oneLine, PLATFORM_LABEL, sentAtUtc, type SuggestionPlatform } from './suggestion';

/** The longest report kept, after masking. The field stops at the same length; the action refuses anything longer. */
export const REPORT_MAX = 2000;
/** The last steps sent with a report, and the longest one. */
export const REPORT_TRAIL_MAX = 12;
export const REPORT_TRAIL_ITEM_MAX = 120;
/** The email side holds ten an hour for one person; Sentry's own send is not limited by it. */
export const REPORT_EMAIL_RATE = { maxAttempts: 10, windowMs: 60 * 60 * 1000 } as const;

/** The text that is sent: trimmed, every email address masked, then cut to REPORT_MAX (masking can lengthen it). */
export function reportMessage(text: unknown): string {
  return maskEmails(String(text ?? '').trim()).slice(0, REPORT_MAX);
}

/** The steps that are sent: strings only, the last 12, each on one line, masked and cut short. */
export function reportSteps(steps: unknown): string[] {
  if (!Array.isArray(steps)) return [];
  return steps
    .filter((s): s is string => typeof s === 'string')
    .slice(-REPORT_TRAIL_MAX)
    .map((s) => maskEmails(s.replace(/\s+/g, ' ').trim()).slice(0, REPORT_TRAIL_ITEM_MAX))
    .filter((s) => s.length > 0);
}

/** What the browser sends the action. Who sent it is never in here: the action reads that from the session. */
export interface ProblemReportInput {
  text: string;
  /** The Bridge page (`pageForPath`): P001 to P017. */
  page: string;
  /** The route key (`routeForPath`), or null where no screen claims the address. */
  route: string | null;
  /** The signal layer's platform (`readSignalPlatform`). */
  platform: string;
  /** The last steps of the failure trail (`readSignalTrail`), oldest first. */
  steps: readonly string[];
}

export type ProblemReportEmailResult =
  | { ok: true }
  | { ok: false; reason: 'signed-out' | 'empty' | 'too-long' | 'rate-limited' | 'unavailable' };

export interface ProblemReportEmailInput {
  text: string;
  role: 'coach' | 'player' | null;
  userId: string;
  page: string | null;
  route: string | null;
  platform: SuggestionPlatform | null;
  steps: readonly string[];
  release: string | null;
  at: Date;
  /** Outside production the subject says which environment sent it, as a suggestion's does. */
  envLabel?: string | null;
}

/**
 * The owner's email: `Problem report (<Coach|Player>): <the first words>`, then the report, the steps that led to it, and
 * the role, user id, screen, platform, release and time. Plain text and simple HTML carry the same lines; the HTML escapes
 * every value.
 */
export function buildProblemReportEmail(input: ProblemReportEmailInput): { subject: string; text: string; html: string } {
  const role = input.role === 'coach' ? 'Coach' : input.role === 'player' ? 'Player' : 'Unknown role';
  const prefix = input.envLabel ? `[${oneLine(input.envLabel, 20)}] ` : '';
  const flat = oneLine(input.text, 400);
  const gist = flat.length > 60 ? `${flat.slice(0, 59).trimEnd()}…` : flat;
  const subject = `${prefix}Problem report (${role}): ${gist}`;

  const screen = [input.page, input.route].filter(Boolean).join(' · ') || 'Unknown';
  const rows: [string, string][] = [
    ['Role', role],
    ['User id', input.userId],
    ['Screen', screen],
    ['Platform', input.platform ? PLATFORM_LABEL[input.platform] : 'Unknown'],
    ['Release', input.release || 'Not set'],
    ['Sent', sentAtUtc(input.at)],
  ];
  const steps = input.steps.length ? input.steps.map((s, i) => `${i + 1}. ${s}`) : ['None recorded'];
  const footer = 'The form promises no name or email, so none is sent. The user id finds the account.';

  const text = [input.text, '', 'Last steps, oldest first:', ...steps, '', '--', ...rows.map(([k, v]) => `${k}: ${v}`), '', footer].join('\n');
  const html = [
    '<div style="font-family:-apple-system,system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1d1d1f">',
    `<p style="white-space:pre-wrap;margin:0 0 20px">${escapeHtml(input.text)}</p>`,
    '<p style="margin:0 0 4px;font-size:13px;color:#6e6e73">Last steps, oldest first</p>',
    input.steps.length
      ? `<ol style="margin:0 0 20px;padding-left:20px;font-size:13px;color:#3a3a3c">${input.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>`
      : '<p style="margin:0 0 20px;font-size:13px;color:#3a3a3c">None recorded</p>',
    '<table style="border-collapse:collapse;font-size:13px;color:#3a3a3c">',
    ...rows.map(([k, v]) => `<tr><td style="padding:2px 16px 2px 0;color:#6e6e73">${escapeHtml(k)}</td><td style="padding:2px 0">${escapeHtml(v)}</td></tr>`),
    '</table>',
    `<p style="margin:20px 0 0;font-size:13px;color:#6e6e73">${escapeHtml(footer)}</p>`,
    '</div>',
  ].join('');
  return { subject, text, html };
}
