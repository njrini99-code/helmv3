'use client';

import dynamic from 'next/dynamic';
import { Component, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { preload } from 'react-dom';
import { chReport } from '../../lib/track';
import { useChPhone } from '../../lib/use-phone';
import type { SceneCamera } from './GolfScene';
import { COURSE_STILL, COURSE_STILL_WIDE, markScenePreloaded, preloadedScene, STILL_BOUGH, STILL_DESK_MEDIA, STILL_PHONE_MEDIA, STILL_PINE } from './scene-preload';
import { skyAt } from './scene-sky';
import { clearSkyBoot, SKY_OFFSET_KEY } from './SkyScript';
import { useLocalHour, useSkyHour } from './use-hour';

/**
 * The painted course is the heaviest thing on these screens and nothing on them
 * waits for it: it loads in its own chunk after the form has painted, and the
 * server never draws it (it needs the viewer's clock, which a server does not
 * have), so the server markup carries a still of the course instead and there is
 * nothing to mismatch. A crash in it leaves the placeholder and never touches
 * the form.
 */
// CH-15907: the form is in the server HTML and usable before the course, which loads in its own chunk. Once it has
// loaded here it is marked as the landing's idle preload marks it, so the next screen's course (sign in to welcome, a
// sign in reached without the landing: the app, a bookmark, a sign out) draws on its first frame instead of going
// through next/dynamic's Suspense again, where the still showed for a beat and the course then cut in over it.
const GolfSceneLazy = dynamic(
  () =>
    import('./GolfScene').then((m) => {
      markScenePreloaded(m);
      return m.GolfScene;
    }),
  { ssr: false, loading: () => null },
);

/** How long a field's focus holds a course that has not mounted yet: the sheet's rise over the keyboard (auth.css, 420ms) and a beat. */
const SETTLE_MS = 600;

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    chReport(error, { surface: 'auth.scene', severity: 'low' });
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The still is a daytime photo. Until the course's chunk has drawn the real sky, the still takes the hour's light: at
 * dusk and night a wash of that sky over it, so the course that fades in over it is the same time of day and a sign in
 * at night does not open on a sunny course (owner, 2026-10-14). Clear by day. Null hour (the server, hydration): no
 * style, so auth.css draws what SkyScript worked out before first paint (clear when it has not run).
 */
export function posterWash(hour: number | null): { background: string; opacity: number } | undefined {
  if (hour === null) return undefined;
  const sky = skyAt(hour);
  return { background: `linear-gradient(to bottom, ${sky.top}, ${sky.amb})`, opacity: Math.min(0.88, Math.round(sky.ambA * 1.4 * 100) / 100) };
}

export function SceneMount({ camera = 'rest', play = false, hour: fixedHour }: { camera?: SceneCamera; play?: boolean; /** A fixed hour, for the dev preview; otherwise the viewer's clock. */ hour?: number }) {
  // P015-A1: the sky follows the sun where the viewer is, not the clock.
  const localHour = useSkyHour();
  const hour = fixedHour ?? localHour;
  const clockHour = useLocalHour();
  // React has the real hour: what SkyScript stamped before first paint gives way to it, and the sun's offset from the
  // clock is kept so the next cold load's first frame is this one (the offset moves by minutes a day).
  useLayoutEffect(() => {
    if (fixedHour !== undefined || localHour === null) return;
    clearSkyBoot();
    if (clockHour === null) return;
    const offset = ((((localHour - clockHour) % 24) + 36) % 24) - 12;
    try {
      localStorage.setItem(SKY_OFFSET_KEY, offset.toFixed(3));
    } catch {
      // Private mode or storage off: the next cold load starts from the clock alone.
    }
  }, [fixedHour, localHour === null, Math.round((localHour ?? 0) * 4)]); // eslint-disable-line react-hooks/exhaustive-deps
  // CH-15909: 820px or less is the phone layout: the course on top, the form on a sheet.
  const phone = useChPhone();
  // Arriving from the landing page, whose idle preload already fetched the course: it draws on the route's first frame
  // with no fade-in, so the daytime still under it never shows (owner, 2026-11-12: "landing > sign in glitchy"). Read
  // once at mount; false on the server and on a hard load (nothing preloads there), so hydration never disagrees.
  const [Preloaded] = useState(preloadedScene);
  const instant = Preloaded !== null;
  // The course's first mount is one long task. Landing in the first tap into a field (on a phone network the chunk often
  // arrives about then), it froze the sheet's rise over the keyboard for a beat and the sheet then jumped the rest of the
  // way in one frame (Chromium trace, 2026-11-29: a 176ms gap, then 214px in a frame). So a field taking focus before
  // the course is up holds the course back until the sheet has settled; the still stays meanwhile, which is the same
  // picture. Once its code has arrived it is never held, so a course on screen is never taken down.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    let t = 0;
    const onFocus = (e: FocusEvent) => {
      // The course's code already arrived: it is drawn (or drawing in this same turn), and nothing is left to hold.
      if (preloadedScene() !== null || !(e.target instanceof HTMLInputElement) || !e.target.closest('.ch-au')) return;
      setHeld(true);
      window.clearTimeout(t);
      // After the rise, and then when the browser is next idle (Safari has no requestIdleCallback: a frame's wait instead).
      t = window.setTimeout(() => {
        const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
        if (ric) ric(() => setHeld(false), { timeout: 800 });
        else requestAnimationFrame(() => requestAnimationFrame(() => setHeld(false)));
      }, SETTLE_MS);
    };
    document.addEventListener('focusin', onFocus);
    // A field focused before this listened (a tap during hydration) holds the course the same way.
    if (document.activeElement instanceof HTMLInputElement && document.activeElement.closest('.ch-au')) onFocus({ target: document.activeElement } as unknown as FocusEvent);
    return () => {
      document.removeEventListener('focusin', onFocus);
      window.clearTimeout(t);
    };
  }, []);
  const drawScene = hour !== null && !held;
  // The stills in the head of the document, ahead of everything the parser meets before the poster (scene-preload); each
  // only on the screens that draw it.
  preload(COURSE_STILL, { as: 'image', fetchPriority: 'high', media: STILL_PHONE_MEDIA });
  preload(COURSE_STILL_WIDE, { as: 'image', fetchPriority: 'high', media: STILL_DESK_MEDIA });
  preload(STILL_PINE.href, { as: 'image', fetchPriority: 'high' });
  preload(STILL_BOUGH.href, { as: 'image', fetchPriority: 'high', media: STILL_DESK_MEDIA });
  return (
    <>
      {/* A still of the actual course is in the server HTML. The form and artwork never wait for the animation chunk. */}
      <div className="ch-au-poster" aria-hidden="true" data-instant={instant ? '' : undefined}>
        <svg className="ch-au-poster__wide" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" focusable="false">
          <image data-ctl="CTL-P015-024" href={COURSE_STILL_WIDE} width="1600" height="1000" />
        </svg>
        <svg className="ch-au-poster__tall" viewBox="650 0 760 1000" preserveAspectRatio="xMidYMax slice" focusable="false">
          <image data-ctl="CTL-P015-025" href={COURSE_STILL} width="1600" height="1000" />
        </svg>
        {/* The pine and the bough, each in a box the course's own rules place (auth.css), so the still matches the course at
            any size; the phone draws the pine only. */}
        <div className="ch-au-poster__pine">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible" focusable="false">
            <image data-ctl="CTL-P015-089" href={STILL_PINE.href} x={STILL_PINE.x} y={STILL_PINE.y} width={STILL_PINE.w} height={STILL_PINE.h} preserveAspectRatio="none" />
          </svg>
        </div>
        <div className="ch-au-poster__bough">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible" focusable="false">
            <image data-ctl="CTL-P015-090" href={STILL_BOUGH.href} x={STILL_BOUGH.x} y={STILL_BOUGH.y} width={STILL_BOUGH.w} height={STILL_BOUGH.h} preserveAspectRatio="none" />
          </svg>
        </div>
        <div className="ch-au-poster__wash" style={posterWash(hour)} />
      </div>
      {drawScene && (
        <SceneBoundary>
          {Preloaded ? (
            <Preloaded hour={hour} crop={phone ? 'tall' : 'wide'} camera={camera} play={play} />
          ) : (
            <Suspense fallback={null}>
              <GolfSceneLazy hour={hour} crop={phone ? 'tall' : 'wide'} camera={camera} play={play} />
            </Suspense>
          )}
        </SceneBoundary>
      )}
    </>
  );
}
