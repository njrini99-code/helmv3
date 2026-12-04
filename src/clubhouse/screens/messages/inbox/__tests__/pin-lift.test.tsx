import { LazyMotion, domMax } from 'motion/react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChMessagesApi } from '../../api/types';
import type { ChConv } from '../../model';

/**
 * MO-18 (motion 3 Dec 2026): pinning a conversation on the phone lifts its tile into Pinned in the same beat as its row
 * leaves Recent. The tile is a PresenceRow in the Pinned card's ListPresence: a new pin arrives (rises 8 px and fades in
 * over the base beat on the iOS curve), an unpin or a reverted pin leaves (shrinks to .96 over the quick beat) while the
 * faces beside it close up. The two cards are rows of their own, so a first pin's card arrives and a last unpin's card
 * leaves instead of either snapping. Reduce Motion: the same rows fade; Animations off: at once.
 *
 * The rows' own content (ConvRow's swipe row, the announcements, message hits) is stubbed: this pins where the presence
 * sits, not what a row draws.
 */
const mode = vi.hoisted(() => ({ now: 'full' as 'full' | 'fade' | 'off' }));
vi.mock('../../../../lib/reduced-motion', async (orig) => ({
  ...(await orig<typeof import('../../../../lib/reduced-motion')>()),
  useChMotionMode: () => mode.now,
  useChReducedMotion: () => mode.now !== 'full',
}));
vi.mock('../ConvRow', async () => {
  const { PresenceRow } = await import('../../../../ui/ListPresence');
  return {
    useConvActions: () => ({ ctx: { bind: () => ({}), openAt: () => {} }, sheets: null, open: () => {} }),
    ConvRow: ({ c }: { c: ChConv }) => (
      <PresenceRow as="button" data-row={c.id}>
        {c.title}
      </PresenceRow>
    ),
  };
});
vi.mock('../../announcements', () => ({ AnnouncementsSection: () => null }));
vi.mock('../../message-hits', () => ({ MessageHits: () => null }));
vi.mock('../../thread-v2', () => ({ noteTappedFace: () => {} }));
vi.mock('../../shared/conv-ui', () => ({ convAvatarId: () => null, convAvatarName: (c: ChConv) => c.title, convYear: () => null }));
vi.mock('../../../../ui/Avatar', () => ({ Avatar: ({ name }: { name: string }) => <span>{name}</span> }));
vi.mock('../../../../ui/Segmented', () => ({ Segmented: () => null }));

const { PhoneInboxV2 } = await import('../PhoneInboxV2');

const conv = (id: string, title: string): ChConv => ({ id, title, group: false, channel: false, lastText: '', unread: 0 }) as unknown as ChConv;
const sam = conv('sam', 'Sam');
const owen = conv('owen', 'Owen');
const ava = conv('ava', 'Ava');
const api = (pins: string[]): ChMessagesApi =>
  ({
    convs: [sam, owen, ava],
    convsLoading: false,
    convsError: null,
    annLoading: false,
    announcements: [{ id: 'a' }],
    pins: { ids: pins },
    viewer: { role: 'coach', userId: 'me' },
    teamName: 'Team',
    typingByConv: new Map(),
    refetchConvs: () => {},
  }) as unknown as ChMessagesApi;

const draw = (pins: string[]) => (
  <LazyMotion features={domMax}>
    <div data-ch-ms-v2="">
      <PhoneInboxV2 api={api(pins)} onNew={() => {}} onTeam={() => {}} />
    </div>
  </LazyMotion>
);

const tiles = (root: ParentNode) => Array.from(root.querySelectorAll('.ch-msv-pinw')).map((t) => ({ who: t.querySelector('.ch-msv-pin__l')?.textContent, leaving: t.hasAttribute('data-leaving') }));
const card = (root: ParentNode, label: string) => root.querySelector(`section[aria-label="${label}"]`);
const recentRow = (root: ParentNode, id: string) => root.querySelector(`[data-row="${id}"]`);

beforeEach(() => {
  mode.now = 'full';
});
afterEach(cleanup);

describe('MO-18: a pin lifts its tile into Pinned as its row leaves Recent', () => {
  it('first paint moves nothing', () => {
    const { container } = render(draw(['owen']));
    expect(container.querySelector('[data-leaving]')).toBeNull();
    expect(container.querySelector('.ch-msv-pinw')?.getAttribute('style') ?? '').not.toMatch(/opacity: 0/);
  });

  it('pinning Sam: the tile arrives in Pinned in the same render that his row starts leaving Recent', () => {
    const { container, rerender } = render(draw(['owen']));
    rerender(draw(['owen', 'sam']));
    const samTile = Array.from(container.querySelectorAll('.ch-msv-pinw')).find((t) => t.textContent?.includes('Sam'))!;
    // Arriving: it starts from the rise (transparent, 8 px down), not already in place.
    expect(samTile.getAttribute('style')).toMatch(/opacity: 0/);
    expect(samTile.getAttribute('style')).toMatch(/translateY\(8px\)/);
    expect(recentRow(container, 'sam')).toHaveAttribute('data-leaving');
    expect(tiles(container).filter((t) => t.leaving)).toHaveLength(0);
  });

  it('unpinning (or a pin the server reverts) lets the tile leave like a row, while it is still there', () => {
    const { container, rerender } = render(draw(['owen', 'sam']));
    rerender(draw(['owen']));
    expect(tiles(container)).toContainEqual({ who: 'Sam', leaving: true });
    expect(tiles(container)).toContainEqual({ who: 'Owen', leaving: false });
  });

  it('a first pin brings the Pinned card in as a row; the last unpin lets it leave', () => {
    const { container, rerender } = render(draw([]));
    expect(card(container, 'Pinned')).toBeNull();
    rerender(draw(['sam']));
    expect(card(container, 'Pinned')?.getAttribute('style')).toMatch(/opacity: 0/);
    cleanup();
    const second = render(draw(['sam']));
    second.rerender(draw([]));
    expect(card(second.container, 'Pinned')).toHaveAttribute('data-leaving');
    expect(card(second.container, 'Recent')).not.toHaveAttribute('data-leaving');
  });

  it('Reduce Motion: the tile fades in with nothing rising', () => {
    mode.now = 'fade';
    const { container, rerender } = render(draw(['owen']));
    rerender(draw(['owen', 'sam']));
    const samTile = Array.from(container.querySelectorAll('.ch-msv-pinw')).find((t) => t.textContent?.includes('Sam'))!;
    expect(samTile.getAttribute('style') ?? '').toMatch(/opacity: 0/);
    expect(samTile.getAttribute('style') ?? '').not.toMatch(/translate/);
  });

  it('Animations off: the tile is simply there and the row simply gone', () => {
    mode.now = 'off';
    const { container, rerender } = render(draw(['owen']));
    rerender(draw(['owen', 'sam']));
    const samTile = Array.from(container.querySelectorAll('.ch-msv-pinw')).find((t) => t.textContent?.includes('Sam'))!;
    expect(samTile.getAttribute('style') ?? '').not.toMatch(/opacity: 0/);
    expect(recentRow(container, 'sam')).toBeNull();
  });
});
