import { AUTH_ROOMS } from '@/clubhouse/screens/auth/auth-rooms';
import { GateLoading } from '@/clubhouse/screens/auth/GateLoading';

/** Route Suspense fallback for /golf/forgot-password: the sign-in room, as the page draws it. */
export default function Loading() {
  return <GateLoading {...AUTH_ROOMS['/golf/forgot-password']} />;
}
