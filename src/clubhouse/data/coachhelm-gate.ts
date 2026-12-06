import 'server-only';
import { isCoachHelmEnabledForCoach } from '@/lib/coachhelm/v2/gate';
import { chLogServer } from '../lib/track-server';
import type { ChCoachHelmData } from './coachhelm-shape';

/**
 * A leaf of `coachhelm.ts`: the analyst reads need the gate too, and `coachhelm.ts` imports them, so the gate lives here to keep
 * the two from importing each other (a runtime import cycle).
 */
const log = (what: string, err: unknown) => chLogServer('coachhelm', what, err, 'coachhelm');

export const LOOKUP_FAILED = /lookup failed/i;

/**
 * Whether CoachHelm is on for this coach, for the board and for Ask alike (`isCoachHelmEnabledForCoach`: the global switch, the
 * coach's own and the team's). A lookup that failed is `failed`, never "off": the page says it did not load.
 */
export type CoachHelmGate = { status: 'on' } | { status: 'off'; off: NonNullable<ChCoachHelmData['off']> } | { status: 'failed' };

export async function loadCoachHelmGate(coachId: string, teamId?: string | null): Promise<CoachHelmGate> {
  let gate;
  try {
    // The team the coach is acting in decides, not "any team they staff" (audit sweep 2026-12-02).
    gate = await isCoachHelmEnabledForCoach(coachId, undefined, teamId);
  } catch (err) {
    log('gate', err);
    return { status: 'failed' };
  }
  if (gate.effectivelyEnabled) return { status: 'on' };
  if (gate.disabledBy === null && gate.disabledReason && LOOKUP_FAILED.test(gate.disabledReason)) {
    log('gate', gate.disabledReason);
    return { status: 'failed' };
  }
  const by = gate.disabledBy === 'user' || gate.disabledBy === 'team' ? gate.disabledBy : 'global';
  const reason = by !== 'global' && gate.disabledReason && !/^Disabled by (user|team)$/.test(gate.disabledReason) ? gate.disabledReason : null;
  return { status: 'off', off: { by, reason } };
}
