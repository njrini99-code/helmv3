'use client';

import { InsightsPage } from '../screens/practice/InsightsPage';
import { InsightsSkeleton } from '../screens/practice/InsightsSkeleton';
import { PI_DATA, PI_EMPTY, PI_SG_FAILED } from './fixtures-practice-insights';

/**
 * `coachhelm-practice-insights?state=default|empty|hours|hours-empty|weeks2|weeks6|sgfailed|loading` (`error` is the route's own
 * didn't-load page, drawn by the preview route). Six weeks of synthetic plans; nothing reaches a server.
 */
export function PreviewPracticeInsights({ state }: { state?: string }) {
  if (state === 'loading') return <InsightsSkeleton />;
  const data = state === 'empty' || state === 'hours-empty' ? PI_EMPTY : state === 'sgfailed' ? PI_SG_FAILED : PI_DATA;
  const view = state === 'hours' || state === 'hours-empty' ? 'hours' : 'insights';
  const weeks = state === 'weeks2' ? 2 : state === 'weeks6' ? 6 : 4;
  return <InsightsPage key={state ?? 'default'} data={data} view={view} weeks={weeks} />;
}
