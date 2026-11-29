/**
 * Route Suspense fallback for /golf/welcome: nothing, over the stage the layout has already drawn. The boundary stays
 * so a prefetch of the welcome reaches this segment (its layout, the stage) and a tap on Sign in lands on the course,
 * never on golf/loading.tsx's dashboard skeleton (audit A-02). It must not draw the stage itself: a second stage here is
 * swapped for the page's content when the page arrives, and the course restarts.
 */
export default function Loading() {
  return null;
}
