import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The Bell's class-hold row reads the signed-in player's class day from the browser. A fixture preview
 * (/clubhouse-preview, ChShellData.fixture) has no Supabase behind it, so the row must not read there: the UI check's
 * WebKit pages logged the refused call as an uncaught error on every player screen once class awareness lost its flag.
 */

const useMyClassDay = vi.hoisted(() => vi.fn((_opts: { enabled?: boolean }) => ({ day: null, status: 'idle', now: 0, refetch: () => {} })));
vi.mock('../../lib/use-class-day', () => ({ useMyClassDay, refetchMyClassDay: vi.fn() }));
vi.mock('../../screens/classes/class-status-writes', () => ({ deliverHeldNow: vi.fn() }));

import { BellHeldRow } from '../BellHeldRow';
import { ClubhouseMarker } from '../context';

afterEach(() => {
  cleanup();
  useMyClassDay.mockClear();
});

type MarkerProps = { role: 'coach' | 'player'; userId: string; fixture?: boolean };
// The shell's role prop, not an ARIA role: passed as an object so jsx-a11y does not read it as one.
const renderRow = (props: MarkerProps) =>
  render(
    <ClubhouseMarker {...props}>
      <BellHeldRow />
    </ClubhouseMarker>,
  );

const enabledFlags = () => useMyClassDay.mock.calls.map(([opts]) => opts.enabled);

describe('BellHeldRow and the fixture preview', () => {
  it('reads the class day for a signed-in player', () => {
    renderRow({ role: 'player', userId: 'u-1' });
    expect(enabledFlags()).not.toHaveLength(0);
    expect(enabledFlags().every((e) => e === true)).toBe(true);
  });

  it('does not read in a fixture preview, which has no backend', () => {
    renderRow({ role: 'player', userId: 'preview-player', fixture: true });
    expect(enabledFlags()).not.toHaveLength(0);
    expect(enabledFlags().every((e) => e === false)).toBe(true);
  });

  it('does not read for a coach', () => {
    renderRow({ role: 'coach', userId: 'u-2' });
    expect(enabledFlags().every((e) => e === false)).toBe(true);
  });
});
