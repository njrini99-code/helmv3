import { ClubhouseShellSkeleton } from '@/clubhouse/shell/ShellSkeleton';
import { BootSkeleton } from '@/clubhouse/shell/BootSkeleton';
import { AuthRouteLoading } from '@/clubhouse/screens/auth/AuthRouteLoading';
import { BootPaintCue } from '@/clubhouse/shell/BootPaintCue';
import { SplashHide } from '@/clubhouse/shell/SplashHide';

/**
 * Loading UI for EVERYTHING under /golf that has no closer boundary.
 *
 * This is the boundary that covers the async `(dashboard)/layout.tsx` while it
 * resolves session → role → active team (a `loading.tsx` inside a segment sits
 * INSIDE that segment's layout, so a `loading.tsx` in `(dashboard)/` could not cover its
 * own layout's await — only the parent segment's can). It therefore paints on
 * essentially every cold entry into GolfHelm.
 *
 * It paints the Clubhouse shell silhouette and the boot skeleton, so the
 * hand-off to the real shell changes only what is INSIDE the chrome, never the
 * chrome itself (swap audit F-30). Clubhouse is the only coach and player UI
 * (Fairway retired, owner 2026-11-14), so there is no other frame to choose.
 *
 * Blast radius: this also covers `/golf` (a redirect page), `/golf/admin/**`
 * while its own async layout resolves, and `/golf/(auth)/demo`. A route's own
 * `loading.tsx` sits inside that route's layout, so it does not cover an async
 * layout: a layout that awaits (welcome's) paints this skeleton on a client
 * navigation. The Clubhouse sign in reads nothing from the request for that
 * reason (`ClubhouseSignInRoute`).
 */
export default function GolfLoading() {
  // `data-ch-boot-skeleton`: a hard load of the Clubhouse sign in hides this fallback until its own markup is swapped
  // in (SkyScript's front-door boot), so it never opens on a dashboard skeleton.
  // On the way into the front door (a tap on the landing's Log in before its prefetch landed) this boundary is the
  // first one Next meets: AuthRouteLoading draws the sign-in room there instead of the dashboard's skeleton.
  // After the skeleton, BootPaintCue lets an iPhone paint it as it arrives (WebKit holds a page of plain boxes off
  // screen), and SplashHide brings the app's launch splash down two frames after that first paint, so a cold open shows
  // the skeleton while the dashboard layout resolves, not the splash until the whole page is in.
  return (
    <AuthRouteLoading>
      <div data-ch-boot-skeleton="" style={{ display: 'contents' }}>
        <ClubhouseShellSkeleton>
          <BootSkeleton />
        </ClubhouseShellSkeleton>
        <BootPaintCue />
        <SplashHide />
      </div>
    </AuthRouteLoading>
  );
}
