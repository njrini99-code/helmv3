import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const inspector = readFileSync('src/clubhouse/screens/calendar/inspector.tsx', 'utf8');
const data = readFileSync('src/clubhouse/data/calendar.ts', 'utf8');
const views = readFileSync('src/clubhouse/screens/calendar/views.tsx', 'utf8');

describe('the Plan row on a practice (N-00 4.17)', () => {
  it('reads each practice’s plan, and a missing table leaves the row out', () => {
    // Read beside the events (not after them) and awaited with the replies and meeting counts.
    expect(data).toContain('const plansRead = readEventPlans(');
    expect(data).toMatch(/await Promise\.all\(\[[^\]]*\bplansRead,/);
    expect(data).not.toContain('isPracticeTabEnabled');
    expect(data).toContain('.catch(() => null)');
  });
  it('offers a coach the builder on the practice itself', () => {
    expect(inspector).toContain('/golf/dashboard/practice?new=1&event=${e.id}');
  });
  it('shows a player no row until a plan is published', () => {
    expect(inspector).toContain("(coach || e.plan.state !== 'none')");
    // Players can't select the versions table (20261201090100): their live plans come through the player function.
    expect(data).toContain("practiceRpc(sb, 'golf_practice_plan_player_live'");
    expect(data).not.toContain("from('golf_practice_plan_versions')");
  });
  it('marks a practice with a live plan on the calendar', () => {
    expect(views).toContain("e.plan?.state === 'published' || e.plan?.state === 'edited'");
  });
});
