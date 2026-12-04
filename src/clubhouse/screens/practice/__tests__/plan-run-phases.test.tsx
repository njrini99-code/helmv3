import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { PP_PLAN_PART } from '../../../preview/fixtures-practice-plan';
import { PlanRun, runPhase } from '../PlanRun';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/app/golf/actions/practice-plans', () => ({ savePracticePlan: vi.fn() }));
vi.mock('@/app/golf/actions/practice-publish', () => ({ publishPracticePlan: vi.fn() }));
vi.mock('../../../ui/Toast', () => ({ useToast: () => vi.fn() }));

const MIN = 60_000;
const body = PP_PLAN_PART.draft.body; // 180 minutes

/** Run before, during and after practice (1 Dec 2026), the clock in the team's zone. */
describe('runPhase', () => {
  const start = new Date('2026-11-05T19:00:00Z');
  it('counts down for 2 hours before, runs to the end, then says it is over for 2 hours', () => {
    expect(runPhase(start.getTime() - 121 * MIN, start, 180)).toBe('none');
    expect(runPhase(start.getTime() - 120 * MIN, start, 180)).toBe('before');
    expect(runPhase(start.getTime(), start, 180)).toBe('live');
    expect(runPhase(start.getTime() + 179 * MIN, start, 180)).toBe('live');
    expect(runPhase(start.getTime() + 180 * MIN, start, 180)).toBe('after');
    expect(runPhase(start.getTime() + 300 * MIN, start, 180)).toBe('none');
  });
  it('a practice across midnight is one practice: the phase is epochs, never the calendar day', () => {
    // 11:30 PM to 2:30 AM in Auckland; at 12:15 AM it is live.
    const late = new Date('2026-11-05T10:30:00Z'); // 23:30 NZDT (UTC+13)
    expect(runPhase(late.getTime() + 45 * MIN, late, 180)).toBe('live');
  });
});

describe('PlanRun, before, during and after', () => {
  const props = { planId: 'p1', title: 'Plan', version: 3, body };
  it('before the start: "Starts in", where each group begins, and the whole day', () => {
    const now = Date.now();
    render(<PlanRun {...props} zone="America/New_York" serverNow={now} start={new Date(now + 70 * MIN)} />);
    expect(screen.getByRole('heading', { name: /^Starts in 1 h 1[01]$/ })).toBeTruthy();
    expect(screen.getAllByText(/^First, from /).length).toBe(3);
    expect(screen.getByRole('group', { name: 'Today' }).querySelectorAll('li').length).toBe(body.variants.main.blocks.length);
    // PRAC-2: before the start, Run moves the start (Warm-up keeps its length), never the rest.
    expect(screen.queryByRole('group', { name: 'Move the rest of practice' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Move the start' })).toBeTruthy();
  });
  it('during: the block big, the minutes left, what is next, and Move the rest', () => {
    const now = Date.now();
    render(<PlanRun {...props} zone="America/New_York" serverNow={now} start={new Date(now - 5 * MIN)} />);
    expect(document.querySelector('[data-ch="run-live"] .ch-prc-run__big')?.textContent).toBe('Warm-up');
    expect(screen.getByText(/^Next in 2[56] min$/)).toBeTruthy();
    expect(document.querySelector('.ch-prc-run__then b')?.textContent).toBe('Putting rotation');
    expect(screen.getByRole('group', { name: 'Move the rest of practice' })).toBeTruthy();
  });
  it('after: "Practice is over", nothing to shift', () => {
    const now = Date.now();
    render(<PlanRun {...props} zone="America/New_York" serverNow={now} start={new Date(now - 200 * MIN)} />);
    expect(screen.getByRole('heading', { name: 'Practice is over' })).toBeTruthy();
    expect(screen.getByText(/^Ended at \d{1,2}:\d{2}\s?[AP]M · 3 h$/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Move the (rest|start)$/ })).toBeNull();
  });
  it('tells the time in the team’s zone, not this device’s, across midnight', () => {
    const now = Date.now();
    // Started 45 minutes ago at 11:30 PM Auckland time, whatever zone the runner is in.
    const start = new Date(now - 45 * MIN);
    render(<PlanRun {...props} zone="Pacific/Auckland" serverNow={now} start={start} />);
    const fmt = (d: Date) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Pacific/Auckland' }).format(d);
    expect(screen.getByRole('group', { name: 'Up next' }).textContent).toContain(`Ends ${fmt(new Date(start.getTime() + 180 * MIN))}`);
    expect(document.querySelector('[data-ch="run-live"] p.ch-num')?.textContent).toContain(`${fmt(new Date(start.getTime() + 30 * MIN))} to ${fmt(new Date(start.getTime() + 90 * MIN))}`);
  });
  it('names the drill a Team block runs as it was frozen at publish (R12)', () => {
    const withDrill: PlanBodyV2 = { ...body, variants: { ...body.variants, main: { blocks: body.variants.main.blocks.map((b) => (b.id === 'warm' && b.kind === 'team' ? { ...b, drill: { src: 'team', id: 'd1' } } : b)) } } };
    const now = Date.now();
    render(<PlanRun {...props} body={withDrill} zone="America/New_York" serverNow={now} start={new Date(now - 5 * MIN)} drills={{ 'team:d1': { src: 'team', name: 'Gate drill (as published)' } }} />);
    expect(document.querySelector('[data-ch="run-live"] p.ch-num')?.textContent).toContain('Gate drill (as published)');
  });
});
