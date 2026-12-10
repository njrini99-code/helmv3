import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/hub.css'), 'utf8');
const controls = readFileSync(join(process.cwd(), 'src/clubhouse/styles/controls.css'), 'utf8');
/** Every rule whose selector is exactly `.ch-hb-seg__n`, in order. */
const rules = () => [...css.matchAll(/(?:^|\n)\s*\.ch-hb-seg__n \{([^}]*)\}/g)].map((m) => m[1]!);

/**
 * Phone premium sweep (12 Nov 2026): a Hub tab with a count ("Announcements 1", "Tasks 1") drew its label 2px below the
 * tabs without one. The count is an 18px pill, so as inline text it made its tab's line box taller and moved the label's
 * baseline. S6 (10 Dec 2026): the tabs are ui/Segmented, whose label is a centred row (controls.css .ch-seg__l), and the
 * count is a centred grid of its own, so every label sits on one line.
 */
describe('Team Hub’s tabs: one baseline with or without a count', () => {
  it('a tab’s label is a centred row and its count a centred grid', () => {
    const label = controls.match(/\.ch-seg__l \{([^}]*)\}/)?.[1] ?? '';
    expect(label).toMatch(/display:\s*inline-flex;/);
    expect(label).toMatch(/align-items:\s*center;/);
    const first = rules()[0]!;
    expect(first).toMatch(/display:\s*inline-grid;/);
    expect(first).toMatch(/place-items:\s*center;/);
  });

  it('no later rule for the count puts it back to inline text', () => {
    expect(rules().length).toBeGreaterThan(0);
    for (const body of rules().slice(1)) expect(body).not.toMatch(/display:/);
  });
});
