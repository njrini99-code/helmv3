import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { WhatsNewSkeleton } from '../WhatsNewSkeleton';

/**
 * What's new in waiting is the page's shape (P013): the head, the filter, then two days, each a section with its day and count
 * over its rows (the time leading each row on a Mac). It drew a bar and four loose 72px blocks.
 */
afterEach(cleanup);

describe('What’s new in waiting', () => {
  it('CH-13430 the head, the filter, then two day sections, each its heading over its rows at each width', () => {
    const { container } = render(<WhatsNewSkeleton />);
    const main = container.querySelector('main.ch-rd.ch-wn')!;
    expect(main.getAttribute('data-ch-code')).toBe('CH-13430');
    expect([...main.children].map((c) => c.className)).toEqual(['ch-rd-h', 'ch-rd-tools', 'ch-sec', 'ch-sec']);
    const days = [...main.querySelectorAll(':scope > section.ch-sec')];
    expect(days.map((d) => d.querySelectorAll(':scope > .ch-sec__head > .ch-sec__titles > *').length)).toEqual([2, 2]);
    // The Mac's rows lead with the time; the phone's open the line under the title.
    expect(days.map((d) => d.querySelectorAll(':scope > .ch-rd-sk-desk .ch-skel-rows__r').length)).toEqual([4, 3]);
    expect(days.map((d) => d.querySelectorAll(':scope > .ch-rd-sk-phone .ch-skel-rows__r').length)).toEqual([4, 3]);
    for (const d of days) expect(d.getAttribute('aria-hidden')).toBe('true');
  });

  it('CH-13430 draws no loose blocks: no 72px stand-in and no lone bar over the page', () => {
    const { container } = render(<WhatsNewSkeleton />);
    const main = container.querySelector('main')!;
    expect([...main.querySelectorAll<HTMLElement>('.ch-skel')].some((el) => el.style.height === '72px')).toBe(false);
    expect([...main.children].filter((c) => c.classList.contains('ch-skel'))).toEqual([]);
  });
});
