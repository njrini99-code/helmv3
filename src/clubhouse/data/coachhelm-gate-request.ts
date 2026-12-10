import 'server-only';
import { cache } from 'react';
import { isCoachHelmEnabledForCoach } from '@/lib/coachhelm/core/gate';

/**
 * Whether CoachHelm is on for a coach, once per request. The shell asks (the Ask key), and so does each page that draws
 * CoachHelm (Home's board, Practice, the Ask page): each ask was its own read of the coach row, the coach's settings and the team
 * staff, so a coach's Home paid for them two or three times (Sentry, 6 Dec 2026: the same coach read 6 to 8 times per Home load).
 * React `cache()` keys on its arguments by value for the length of one render, so the layout's ask and the page's are one read.
 * Outside a render (a server action, a test) it simply calls through. The team is part of the key: the acting team decides
 * (audit sweep 2026-12-02), so a read with no team and a read with one stay separate.
 */
export const coachHelmGateForRequest = cache((coachId: string, teamId: string | null) =>
  isCoachHelmEnabledForCoach(coachId, undefined, teamId),
);
