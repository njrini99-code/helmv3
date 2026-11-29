'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { authRoomFor } from './auth-rooms';
import { GateLoading } from './GateLoading';

/**
 * golf/loading.tsx's fallback: on the way into the front door the sign-in room, as that route's own loading screen draws
 * it; everywhere else the dashboard's skeleton it is given.
 */
export function AuthRouteLoading({ children }: { children: ReactNode }) {
  const room = authRoomFor(usePathname());
  return room ? <GateLoading {...room} /> : <>{children}</>;
}
