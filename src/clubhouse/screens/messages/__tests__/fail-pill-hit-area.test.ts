import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Bug (Messages tab scout, 2026-12-03): Try again and Discard under a failed bubble were about 18 px tall. They keep their
 * footnote size in the pill, and each takes a 44 px tall hit area (jsdom draws no layout, so the rule is read as text).
 */
const css = readFileSync(resolve(__dirname, '../../../styles/messages-thread.css'), 'utf8');
const rule = (selector: string) => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('the failed-send pill’s actions (MSG-216)', () => {
  it('each button anchors a 44 px tall hit area, centred on it', () => {
    expect(rule('[data-ch-ms-v2] .ch-ms-msg__fail button')).toMatch(/position: relative;/);
    const hit = rule('[data-ch-ms-v2] .ch-ms-msg__fail button::after');
    expect(hit).toMatch(/content: "";/);
    expect(hit).toMatch(/position: absolute;/);
    expect(hit).toMatch(/height: 44px;/);
    expect(hit).toMatch(/top: 50%;/);
    expect(hit).toMatch(/transform: translateY\(-50%\);/);
  });

  it('sideways it reaches no more than half the gap between the two, so the areas never overlap', () => {
    const gap = Number(/gap: (\d+)px;/.exec(rule('[data-ch-ms-v2] .ch-ms-msg__fail'))?.[1]);
    const hit = rule('[data-ch-ms-v2] .ch-ms-msg__fail button::after');
    for (const side of ['left', 'right']) {
      const reach = -Number(new RegExp(`${side}: (-?\\d+)px;`).exec(hit)?.[1]);
      expect(reach * 2, side).toBeLessThanOrEqual(gap);
    }
  });

  it('the visible size is unchanged: no padding or min-height on the buttons', () => {
    const button = rule('[data-ch-ms-v2] .ch-ms-msg__fail button');
    expect(button).not.toMatch(/padding|min-height|height:/);
  });
});
