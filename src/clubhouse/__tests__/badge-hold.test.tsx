// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GolfUserData } from '@/contexts/golf-user-context';

const { bundleMock, userRef } = vi.hoisted(() => ({
  bundleMock: vi.fn(),
  userRef: { current: null as unknown as Partial<GolfUserData> },
}));

vi.mock('@/app/golf/actions/notification-badges', () => ({ getNotificationBadgeBundle: bundleMock }));
vi.mock('@/app/golf/actions/player-notifications', () => ({ markAnnouncementsSeen: vi.fn() }));
vi.mock('@/contexts/golf-user-context', () => ({ useGolfUser: () => userRef.current }));
vi.mock('@/lib/utils/capacitor', () => ({ isNativeApp: () => false }));

import { INITIAL_FETCH_FALLBACK_DELAY, NotificationBadgeProvider, useNotificationBadges } from '@/contexts/notification-badge-context';
import { PREVIEW_SHELL } from '../preview/fixtures';
import { badgeCount } from '../shell/badge-count';
import { CH_NAV_PLAYER } from '../shell/nav';

const PLAYER = { role: 'player', userId: 'u1', playerId: 'p1', teamId: 't1' } as const;
const hub = CH_NAV_PLAYER.find((i) => i.id === 'hub')!;
const messages = CH_NAV_PLAYER.find((i) => i.badge === 'messages')!;

/** The Clubhouse nav's own numbers, as the sidebar and the phone's section switch draw them (badgeCount). */
function NavBadges() {
  const b = useNotificationBadges();
  return (
    <div>
      <span data-testid="hub">{String(badgeCount(hub, b, PREVIEW_SHELL))}</span>
      <span data-testid="messages">{String(badgeCount(messages, b, PREVIEW_SHELL))}</span>
    </div>
  );
}

/** A player's poll: each count is a number, or null when that count's read failed. */
function bundle(counts: { unreadAnnouncements: number | null; pendingTasks: number | null; unseenTravel: number | null; unreadMessages: number | null }) {
  return {
    player: { success: true, data: { calendarNotifications: 0, unseenAnnouncements: [], lastSeenAt: null, ...counts } },
    coach: null,
    alerts: null,
    unread: { success: true, data: { unread: 0 } },
  };
}

const shown = () => [screen.getByTestId('hub').textContent, screen.getByTestId('messages').textContent];
const poll = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('Clubhouse nav badges hold a count that did not read (CH-1212)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    bundleMock.mockReset();
    userRef.current = PLAYER;
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('CH-1212 the Team Hub and Messages badges keep their last number through a failed read, and a read 0 clears them', async () => {
    bundleMock
      .mockResolvedValueOnce(bundle({ unreadAnnouncements: 2, pendingTasks: 1, unseenTravel: 1, unreadMessages: 3 }))
      .mockResolvedValueOnce(bundle({ unreadAnnouncements: null, pendingTasks: null, unseenTravel: null, unreadMessages: null }))
      .mockResolvedValueOnce(bundle({ unreadAnnouncements: 0, pendingTasks: 0, unseenTravel: 0, unreadMessages: 0 }));
    render(
      <NotificationBadgeProvider>
        <NavBadges />
      </NotificationBadgeProvider>,
    );
    await poll(INITIAL_FETCH_FALLBACK_DELAY + 500);
    expect(shown()).toEqual(['4', '3']);

    // Every count failed to read: the nav keeps what it showed, never no badge.
    await poll(45_000);
    expect(bundleMock).toHaveBeenCalledTimes(2);
    expect(shown()).toEqual(['4', '3']);

    // Read, and nothing waiting: the badges clear.
    await poll(45_000);
    expect(bundleMock).toHaveBeenCalledTimes(3);
    expect(shown()).toEqual(['null', 'null']);
  });

  it('CH-1212 one count that failed holds only its own part of the Team Hub sum', async () => {
    bundleMock
      .mockResolvedValueOnce(bundle({ unreadAnnouncements: 2, pendingTasks: 1, unseenTravel: 1, unreadMessages: 0 }))
      .mockResolvedValueOnce(bundle({ unreadAnnouncements: null, pendingTasks: 0, unseenTravel: 0, unreadMessages: 0 }));
    render(
      <NotificationBadgeProvider>
        <NavBadges />
      </NotificationBadgeProvider>,
    );
    await poll(INITIAL_FETCH_FALLBACK_DELAY + 500);
    expect(shown()).toEqual(['4', 'null']);
    await poll(45_000);
    // Announcements held at 2; tasks and travel read as 0.
    expect(shown()).toEqual(['2', 'null']);
  });
});
