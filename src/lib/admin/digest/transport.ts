import { Resend } from 'resend';
import type { DigestEmail } from './build-digest';

/**
 * DEDICATED ops-notification transport (owner decision #10).
 * Own client instance + OWN SECRET (OPS_DIGEST_RESEND_API_KEY) — follows
 * the codebase's isolated-client-per-surface convention (see
 * the notification layer's own refusal to share clients) with a stricter
 * secret boundary. Touches ZERO customer-outreach tables and imports ZERO
 * CRM code. Fail-soft: unconfigured → skipped, never a cron failure.
 */

let _client: Resend | null | undefined;

function getOpsClient(): Resend | null {
  if (_client !== undefined) return _client;
  const key = process.env.OPS_DIGEST_RESEND_API_KEY;
  _client = key ? new Resend(key) : null;
  return _client;
}

export function __resetOpsTransportForTests(): void {
  _client = undefined;
}

export interface SendOpsDigestResult {
  sent: boolean;
  skipped: boolean;
  reason?: string;
  messageId?: string;
  /**
   * The addresses this actually went to.
   *
   * Reported back so callers can log where a briefing landed. Without it,
   * `{ sent: true }` cannot distinguish "never sent" from "sent to an address
   * you weren't reading" — the exact ambiguity that made a 2026-08-04
   * "the Cup of Helm never arrived" report take a full investigation to
   * resolve (it had arrived, at the other address).
   */
  recipients?: string[];
}

const DEFAULT_FROM = 'Cup of Helm <bridge@helmsportslabs.com>';

/**
 * Recipients, parsed from a comma-separated OPS_DIGEST_TO.
 *
 * The briefing goes to more than one inbox (owner, 2026-07-30: the admin alias
 * AND a personal address). Resend's `to` takes an array; handing it the raw
 * "a@x.com, b@y.com" string instead is rejected as one malformed address, so
 * the split is required rather than cosmetic. Blank entries from a trailing
 * comma are dropped, and an all-blank value is treated as unconfigured.
 */
function opsRecipients(): string[] {
  return (process.env.OPS_DIGEST_TO ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export interface OpsAlert {
  subject: string;
  text: string;
  html?: string;
  /**
   * Where the owner's reply goes, when it should go to someone other than the
   * sender (a Clubhouse suggestion replies to the person who sent it). Unset,
   * the mail has no Reply-To, as the digest never has.
   */
  replyTo?: string;
}

/**
 * One-off ops notification through the same dedicated transport — for events
 * that shouldn't wait for the daily digest (e.g. a new demo request). Same
 * fail-soft contract: unconfigured → skipped, never throws.
 */
export async function sendOpsAlert(alert: OpsAlert): Promise<SendOpsDigestResult> {
  const client = getOpsClient();
  if (!client) return { sent: false, skipped: true, reason: 'ops-transport-not-configured' };

  const to = opsRecipients();
  if (to.length === 0) return { sent: false, skipped: true, reason: 'missing-recipient' };

  const { data, error } = await client.emails.send({
    from: process.env.OPS_DIGEST_FROM || DEFAULT_FROM,
    to,
    subject: alert.subject,
    text: alert.text,
    ...(alert.html ? { html: alert.html } : {}),
    ...(alert.replyTo ? { replyTo: alert.replyTo } : {}),
  });
  if (error) return { sent: false, skipped: false, reason: error.message ?? 'send failed', recipients: to };
  return { sent: true, skipped: false, messageId: data?.id, recipients: to };
}

export async function sendOpsDigest(email: DigestEmail): Promise<SendOpsDigestResult> {
  return sendOpsAlert({ subject: email.subject, text: email.text, html: email.html });
}
