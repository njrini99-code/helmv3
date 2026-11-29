import { AUTH_ROOMS } from '@/clubhouse/screens/auth/auth-rooms';
import { GateLoading } from '@/clubhouse/screens/auth/GateLoading';

/** Route Suspense fallback for /golf/signup: the sign-in room, never a skeleton of another page. */
export default function Loading() {
  return <GateLoading {...AUTH_ROOMS['/golf/signup']} />;
}
