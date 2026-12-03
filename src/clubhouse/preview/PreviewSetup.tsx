'use client';

import { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ChResult, ChSetupPorts } from '../screens/rounds/setup/shape';
import { RoundEntrySkeleton } from '../screens/rounds/setup/RoundEntrySkeleton';
import { RoundSetup } from '../screens/rounds/setup/RoundSetup';
import { previewSharePorts } from './PreviewRounds';
import { PREVIEW_SETUP_COURSES, PREVIEW_SETUP_QUALIFIERS, PREVIEW_SETUP_TEES, PREVIEW_SETUP_TODAY, previewTeeHoles } from './fixtures-setup';

const wait = <T,>(v: T, ms = 450) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const failed = (what: string): ChResult<never> => ({ ok: false, error: `Preview: ${what} is set to fail.` });

/**
 * Round setup with fake ports for the dev preview. `?state=` failcourses |
 * failtees | failholes | failstart make that read or the start fail;
 * noqualifiers and qualifiersfailed change the qualifier list; loading holds
 * the page's loading state (CH-11407). Live sharing is on, as on the live page, with Coaches and team as the
 * player's default. Start opens the tracking preview. `?qualifier=` opens on that qualifier, as the live page does.
 * Nothing reaches the server.
 */
export function PreviewSetup({ state }: { state?: string }) {
  const router = useRouter();
  const preselect = useSearchParams().get('qualifier');
  const ports = useMemo<ChSetupPorts>(
    () => ({
      listCourses: () => wait(state === 'failcourses' ? failed('the course library') : { ok: true, data: PREVIEW_SETUP_COURSES }),
      listTees: (id) => wait(state === 'failtees' ? failed('the tees') : { ok: true, data: PREVIEW_SETUP_TEES[id] ?? [] }),
      teeHoles: (id) => wait(state === 'failholes' ? failed('the scorecard') : { ok: true, data: previewTeeHoles(id) }),
      start: () => wait(state === 'failstart' ? failed('starting a round') : { ok: true, data: { roundId: 'preview-round' } }, 900),
    }),
    [state],
  );
  const liveShare = useMemo(() => previewSharePorts('team'), []);
  const qualifiers = state === 'noqualifiers' ? [] : state === 'qualifiersfailed' ? null : PREVIEW_SETUP_QUALIFIERS;
  if (state === 'loading') return <RoundEntrySkeleton />;
  return <RoundSetup ports={ports} liveShare={liveShare} qualifiers={qualifiers} today={PREVIEW_SETUP_TODAY} backHref="/clubhouse-preview/rounds" preselectQualifierId={preselect} onStarted={() => router.push('/clubhouse-preview/track')} />;
}
