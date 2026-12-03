// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../shell/phone-chrome', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  usePhoneTabsHidden: vi.fn(),
  usePhoneImmersive: vi.fn(),
}));

import { PREVIEW_SETUP_COURSES, PREVIEW_SETUP_TEES, PREVIEW_SETUP_TODAY, previewTeeHoles } from '../../../../preview/fixtures-setup';
import type { LivePrefs, LiveSharePorts } from '../../../../live/share-ports';
import { usePhoneImmersive, usePhoneTabsHidden } from '../../../../shell/phone-chrome';
import { ToastProvider } from '../../../../ui/Toast';
import { RoundEntrySkeleton } from '../RoundEntrySkeleton';
import { RoundSetup } from '../RoundSetup';
import type { ChSetupPorts } from '../shape';
import '../../../../__tests__/dialog-polyfill';

afterEach(cleanup);

const ok = <T,>(data: T) => Promise.resolve({ ok: true as const, data });

/** New round as it opens: no course yet, no qualifier open, the player's sharing default still on its way. */
function page(): Element {
  const ports: ChSetupPorts = {
    listCourses: vi.fn(() => ok(PREVIEW_SETUP_COURSES)),
    listTees: vi.fn((id: string) => ok(PREVIEW_SETUP_TEES[id] ?? [])),
    teeHoles: vi.fn((id: string) => ok(previewTeeHoles(id))),
    start: vi.fn(() => ok({ roundId: 'r-1' })),
  };
  const liveShare: LiveSharePorts = {
    loadPrefs: vi.fn(() => new Promise<LivePrefs | null>(() => {})),
    loadRoundShare: vi.fn(async () => 'off' as const),
    setNext: vi.fn(),
    setShare: vi.fn(),
    setPrefs: vi.fn(),
  };
  const { container } = render(
    <ToastProvider>
      <RoundSetup ports={ports} liveShare={liveShare} qualifiers={[]} today={PREVIEW_SETUP_TODAY} backHref="/golf/dashboard/rounds" onStarted={vi.fn()} />
    </ToastProvider>,
  );
  return container.querySelector('main.ch-rsu')!;
}

function skeleton(): Element {
  const { container } = render(<RoundEntrySkeleton />);
  return container.querySelector('main.ch-rsu')!;
}

const tagged = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`;

/** What the eye takes in, top to bottom: the band, each column's cards, the headings, each field's label, choices and lines, and the dock. */
function outline(main: Element) {
  return {
    band: [...main.querySelectorAll('.ch-rsu-band > *')].map(tagged),
    title: main.querySelector('.ch-rsu-band h1')?.textContent,
    intro: main.querySelector('.ch-rsu-band > p')?.textContent,
    steps: [...main.querySelectorAll('.ch-rsu-spine li')].map((li) => `${li.textContent} ${li.className}`),
    columns: [...main.querySelectorAll('.ch-rsu-cols > .ch-rsu-col')].map((col) => [...col.children].map(tagged)),
    course: [...main.querySelectorAll('.ch-rsu-course > * > *')].map((el) => el.className),
    headings: [...main.querySelectorAll('.ch-rsu-cols h2')].map((h) => h.textContent),
    fields: [...main.querySelectorAll('.ch-rsu-field')].map((f) => ({
      label: f.firstElementChild?.textContent,
      choices: f.querySelector('.ch-seg')?.children.length ?? 0,
      lines: [...f.querySelectorAll(':scope > .ch-rsu-field__hint')].map((h) => h.textContent),
    })),
    dock: [...main.querySelectorAll('.ch-rsu-dock > *')].map(tagged),
    dockLine: main.querySelector('.ch-rsu-dock__s')?.textContent,
  };
}

describe('New round loads as itself (PMAC-03, CH-11407)', () => {
  it('the loading page is the setup page as it opens: the same band, cards, fields and dock, in order', () => {
    const loaded = outline(page());
    cleanup();
    const loading = outline(skeleton());
    expect(loading).toEqual(loaded);
    // The outline is the page's, not an empty one.
    expect(loaded.headings).toEqual(['Round details', 'Scorecard']);
    expect(loaded.fields.map((f) => f.label)).toEqual(['Round type', 'Date', 'Holes', 'Starting hole', 'Show this round live to']);
    expect(loaded.fields.map((f) => f.choices)).toEqual([3, 0, 2, 0, 3]);
  });

  it('it is busy and nothing in it can be used before the page is ready; Browse courses is drawn as it will be', () => {
    const main = skeleton();
    expect(main.getAttribute('aria-busy')).toBe('true');
    expect(main.getAttribute('data-ch-code')).toBe('CH-11407');
    expect(main.querySelectorAll('[role="radio"], input').length).toBe(0);
    const keys = [...main.querySelectorAll('button, select')] as Array<HTMLButtonElement | HTMLSelectElement>;
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) expect(k.disabled).toBe(true);
    const browse = [...main.querySelectorAll('button')].find((b) => b.textContent === 'Browse courses')!;
    expect(browse.hasAttribute('data-ch-prehydrate')).toBe(true);
    // The way back works while it loads.
    expect(main.querySelector('a.ch-rsu-band__back')?.getAttribute('href')).toBe('/golf/dashboard/rounds');
    // No grey slab stands in for a card: the old skeleton's blocks are gone.
    expect(main.querySelectorAll('.ch-skel--block').length).toBe(0);
  });

  it('on the phone the tab bar is hidden from the first paint, as the page hides it', () => {
    vi.mocked(usePhoneTabsHidden).mockClear();
    vi.mocked(usePhoneImmersive).mockClear();
    skeleton();
    expect(usePhoneTabsHidden).toHaveBeenCalledWith(true);
    expect(usePhoneImmersive).toHaveBeenCalledWith(true);
  });
});
