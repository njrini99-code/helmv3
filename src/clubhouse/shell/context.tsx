'use client';

import { createContext, useContext, type ReactNode } from 'react';

const InClubhouse = createContext(false);
const Role = createContext<'coach' | 'player' | null>(null);
const ClassAwareness = createContext(false);
const UserId = createContext<string | null>(null);

/** Which of CoachHelm's views are on: the flag registry is server-only, so the shell reads them once and hands them down. Outside the shell, none. */
export interface ChHelmViews {
  /** The player's Ask is a view of the page. */
  playerAsk?: boolean;
  /** Team first: the coach's first view is Team, not Board. */
  team?: boolean;
}
const HelmViews = createContext<ChHelmViews>({});

/** Marks a subtree as rendered inside the Clubhouse shell, for the signed-in role. */
export function ClubhouseMarker({
  children,
  role = null,
  userId = null,
  classAwareness = false,
  helmViews,
}: {
  children: ReactNode;
  role?: 'coach' | 'player' | null;
  /** The signed-in person's auth user id: what this device's drafts are kept under (lib/use-local-draft.ts). */
  userId?: string | null;
  classAwareness?: boolean;
  helmViews?: ChHelmViews;
}) {
  return (
    <InClubhouse.Provider value>
      <Role.Provider value={role}>
        <UserId.Provider value={userId}>
          <ClassAwareness.Provider value={classAwareness}>
            <HelmViews.Provider value={helmViews ?? NO_VIEWS}>{children}</HelmViews.Provider>
          </ClassAwareness.Provider>
        </UserId.Provider>
      </Role.Provider>
    </InClubhouse.Provider>
  );
}

const NO_VIEWS: ChHelmViews = {};

/** Which of CoachHelm's views the strips offer. */
export function useHelmViews(): ChHelmViews {
  return useContext(HelmViews);
}

/**
 * True inside the Clubhouse shell. Shared route files (template, loading,
 * error boundaries) use it to step aside so Fairway UI never renders inside
 * the Clubhouse frame.
 */
export function useInClubhouse(): boolean {
  return useContext(InClubhouse);
}

/** The shell's role, for route files (loading) that draw a role's own shape before its page loads. */
export function useClubhouseRole(): 'coach' | 'player' | null {
  return useContext(Role);
}

/**
 * The signed-in person's user id, for what this device keeps for them alone (a typed draft). Null outside the shell (a
 * preview, a bare screen in a test): with no one to key it to, nothing is kept.
 */
export function useClubhouseUserId(): string | null {
  return useContext(UserId);
}

/**
 * P-10: whether class awareness (`class_awareness_v1`) is on for this session. The flag registry is server-only, so the
 * shell reads it once and hands it down here. Every class read and every class line starts from this: false means no
 * RPC, no new column in a query, nothing drawn. Outside the shell (a bare screen in a test) it reads false.
 */
export function useClassAwareness(): boolean {
  return useContext(ClassAwareness);
}
