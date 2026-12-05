// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TournamentsLoading } from '../TournamentsLoading';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => '/golf/dashboard/tournaments', useSearchParams: () => new URLSearchParams() }));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

/**
 * Events, Compare and History are three routes under one switch. The tap that moved from one to the next used to replace the
 * switch with a grey bar for the load and bring it back: the control just used must stay itself, held still at the view the
 * address names (inert, hidden from assistive tech), and a view with no switch must not draw one.
 */
describe('the Tournaments loading states and the view switch', () => {
  it.each([
    ['home', 'Events'],
    ['compare', 'Compare'],
    ['history', 'History'],
  ] as const)('%s: the real switch, held, with %s selected', (view, selected) => {
    const c = render(<TournamentsLoading title="Tournaments" view={view} />).container;
    const holder = c.querySelector('.ch-tour-views');
    expect(holder).not.toBeNull();
    expect(holder!.hasAttribute('inert')).toBe(true);
    expect(holder!.getAttribute('aria-hidden')).toBe('true');
    const on = holder!.querySelector('[aria-checked="true"], [aria-selected="true"], [aria-pressed="true"], [data-selected="true"]');
    expect(on?.textContent).toContain(selected);
  });

  it.each(['desk', 'form', 'lineup', 'live', 'links'] as const)('%s: no switch', (view) => {
    const c = render(<TournamentsLoading title="Tournaments" view={view} />).container;
    expect(c.querySelector('.ch-tour-views')).toBeNull();
  });

  it('Events holds Link rounds’ place beside the switch only where this device last saw the button', () => {
    const held = (c: HTMLElement) => c.querySelectorAll('.ch-tour-head__a .ch-skel').length;
    expect(held(render(<TournamentsLoading title="Tournaments" view="home" />).container)).toBe(1);
    cleanup();
    window.localStorage.setItem('ch-tour-links', '1');
    expect(held(render(<TournamentsLoading title="Tournaments" view="home" />).container)).toBe(2);
    cleanup();
    expect(held(render(<TournamentsLoading title="Tournaments" view="compare" />).container)).toBe(1);
  });
});
