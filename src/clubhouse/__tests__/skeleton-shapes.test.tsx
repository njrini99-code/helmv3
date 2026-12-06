// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LiveLoading from '@/app/golf/(dashboard)/dashboard/live/loading';
import { FileSkeleton } from '../screens/coachhelm/file/FileSkeleton';
import { InsightsSkeleton } from '../screens/practice/InsightsSkeleton';
import { PlanFormatSkeleton } from '../screens/practice/PracticeSkeletons';
import { CourseHistorySkeleton, RoundRecoverSkeleton, RoundRuntimeSkeleton } from '../screens/rounds/RoundsSkeleton';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => '/golf/dashboard', useSearchParams: () => new URLSearchParams() }));

afterEach(cleanup);

/**
 * Route loading states that no page test pinned: each is one busy page that says what it is loading, draws bars (the shared
 * skeleton, so no shimmer of its own) and holds nothing to press or read, so a screen reader and a keyboard skip it.
 */
const SKELETONS: ReadonlyArray<[string, () => ReactElement]> = [
  ['Live rounds', () => <LiveLoading />],
  ['Practice insights', () => <InsightsSkeleton />],
  ['Practice plan format', () => <PlanFormatSkeleton />],
  ['Round in play', () => <RoundRuntimeSkeleton />],
  ['Course history', () => <CourseHistorySkeleton />],
  ['Recover a round', () => <RoundRecoverSkeleton />],
  ['A player’s file', () => <FileSkeleton first="Jonah" />],
];

describe('route loading states that no page test pinned', () => {
  it.each(SKELETONS)('%s is one busy page with bars and nothing to press', (_name, skeleton) => {
    const { container } = render(skeleton());
    const mains = container.querySelectorAll('main');
    expect(mains.length).toBe(1);
    expect(mains[0]!.getAttribute('aria-busy')).toBe('true');
    expect(mains[0]!.getAttribute('aria-label')).toMatch(/^Loading /);
    expect(container.querySelectorAll('.ch-skel').length).toBeGreaterThan(3);
    // Held controls are the one exception: inert and hidden from assistive tech (the Practice tabs).
    for (const el of container.querySelectorAll('h1, h2, h3, a, button, input')) expect(el.closest('[inert][aria-hidden="true"]')).not.toBeNull();
  });
});

/**
 * The shell finds a route's loading state by its mark, `main[aria-busy='true'][aria-label^='Loading']` (RouteFrame's arrival fade and
 * hold, the top bar hiding its actions, the sign-in curtain's wait). A skeleton page that is busy with any other label, or none, is
 * none of those: Practice insights and a player's file were. Every `<main aria-busy="true">` written out in a skeleton says Loading.
 */
describe('a busy page that is written out says Loading', () => {
  const files: string[] = [];
  (function walk(d: string) {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) {
        if (n !== '__tests__') walk(p);
      } else if (n.endsWith('.tsx')) files.push(p);
    }
  })(join(__dirname, '..'));
  it('every <main aria-busy="true"> with a fixed busy flag carries a Loading label', () => {
    const bad: string[] = [];
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      for (const m of t.matchAll(/<main\b[^>]*?aria-busy="true"[^>]*>/gs)) {
        if (!/aria-label=(?:"Loading|\{`Loading|\{label\}|\{labelFor)/.test(m[0])) bad.push(f);
      }
    }
    expect(bad).toEqual([]);
  });
});
