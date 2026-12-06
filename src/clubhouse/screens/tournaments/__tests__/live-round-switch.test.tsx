// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tourFixture } from '../../../preview/fixtures-tournaments';
import { LiveRound } from '../LiveRound';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push, replace: vi.fn() }), usePathname: () => '/golf/dashboard/tournaments', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/golf/actions/tournaments', () => ({ enterTournamentScore: vi.fn(), setTournamentRoundStatus: vi.fn() }));
vi.mock('@/app/golf/actions/tournaments-holes', () => ({ saveTournamentHole: vi.fn() }));

afterEach(() => {
  cleanup();
  push.mockClear();
});

/**
 * The round switch (R1, R2, R3) changes only the address's query, so the route shows no loading state while the next round
 * is read, and the switch took its choice from the page's data: a tap showed nothing until the server answered. The switch
 * answers at once, and follows the page's round when the page lands.
 */
describe('the live round switch', () => {
  const data = tourFixture('live').live;
  const group = (c: HTMLElement) => c.querySelector('.ch-tour-live-rounds [role="radiogroup"], .ch-tour-live-rounds [role="tablist"]');

  it('selects the tapped round before the page answers, and asks for it', () => {
    const { container } = render(<LiveRound data={data} load="ready" phone={false} />);
    const on = () => container.querySelector('.ch-tour-live-rounds .is-on')?.textContent ?? '';
    expect(group(container)).not.toBeNull();
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('.ch-tour-live-rounds .ch-seg__b')];
    const other = buttons.find((b) => !b.classList.contains('is-on'))!;
    const first = on();
    act(() => {
      fireEvent.click(other);
    });
    expect(on()).toBe(other.textContent);
    expect(on()).not.toBe(first);
    expect(push).toHaveBeenCalledTimes(1);
    expect(String(push.mock.calls[0]![0])).toContain('round=');
  });
});
