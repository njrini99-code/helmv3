import Anthropic from '@anthropic-ai/sdk';
import { classifyProviderFault, type ProviderFaultKind } from '@/lib/admin/provider-fault';
import { isModelTimeout, MissingModelKeyError } from './engine/model';
import type { ChatErrorAction, ChatErrorKind } from './engine/protocol';

/**
 * What a coach (or a player) reads when a turn fails: one plain sentence, written for them, and whether trying again can help.
 *
 * An upstream error carries provider internals (an account, a key, a quota), and the shared classifier's own summary is written for the
 * operator who has to fix it ("the Anthropic account rejected the configured credential"). None of that belongs on a coach's screen, and
 * a Retry button beside "retrying will not help" is a lie (audit 2026-12-02, finding 3). So the detail stays in the server log (the route's
 * `logModelError` writes the classified fault and the provider's own words) and the coach gets the sentence below.
 *
 * `action` is `retry` only where a second attempt can plausibly work: a busy provider, a timeout, a dropped connection, an error nobody
 * has classified. A fault only the operator can cure (credit, key, plan) is `none`.
 */
export type TurnErrorCopy = { message: string; action: ChatErrorAction; kind: ChatErrorKind };

export const TURN_ERROR_COPY = {
  /** The service behind CoachHelm cannot answer and only Helm can change that: a key, an account, a plan. */
  unavailable: 'CoachHelm is not available right now. This is on our side, not yours, and Helm has been told. Please try again later.',
  /** The provider is throttling or overloaded. */
  busy: 'CoachHelm is busy right now. Give it a minute, then try again.',
  /** The call took longer than a turn may. */
  timeout: 'That took too long, so it was stopped. Try again, or ask for a smaller piece of it.',
  /** The connection to the model service dropped, or it answered with a server error. */
  connection: 'CoachHelm lost its connection while answering. Please try again.',
  /** Anything nobody has classified. */
  generic: 'Something went wrong while answering. Please try again.',
} as const;

const OPERATOR_ONLY: ReadonlySet<ProviderFaultKind> = new Set(['credit_exhausted', 'plan_gated_model', 'invalid_credential', 'missing_credential']);

const statusOf = (error: unknown): number | null => {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : null;
};

export function describeTurnError(error: unknown): TurnErrorCopy {
  if (error instanceof MissingModelKeyError) return { message: TURN_ERROR_COPY.unavailable, action: 'none', kind: 'model' };
  const fault = classifyProviderFault(error);
  if (fault) {
    if (OPERATOR_ONLY.has(fault.kind)) return { message: TURN_ERROR_COPY.unavailable, action: 'none', kind: 'model' };
    return { message: TURN_ERROR_COPY.busy, action: 'retry', kind: 'model' };
  }
  if (isModelTimeout(error)) return { message: TURN_ERROR_COPY.timeout, action: 'retry', kind: 'model' };
  const status = statusOf(error);
  // An API key the provider refused or an account it will not serve (401, 403) is the operator's to fix whatever its words were.
  if (status === 401 || status === 403) return { message: TURN_ERROR_COPY.unavailable, action: 'none', kind: 'model' };
  if (status === 429 || status === 529) return { message: TURN_ERROR_COPY.busy, action: 'retry', kind: 'model' };
  if (error instanceof Anthropic.APIConnectionError || (status !== null && status >= 500)) return { message: TURN_ERROR_COPY.connection, action: 'retry', kind: 'model' };
  return { message: TURN_ERROR_COPY.generic, action: 'retry', kind: 'model' };
}
