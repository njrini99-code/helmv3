import type { GolfScene } from './GolfScene';

/**
 * The still of the course under the painted one (SceneMount's poster). It is drawn by an SVG <image>, which the browser's
 * preload scanner never sees: on a cold sign in the frame showed bare until the parser reached it and the photo popped in.
 * SceneMount asks for it in the document head; the landing warms it while idle, with the course.
 */
export const COURSE_STILL = '/clubhouse/auth/course-arrival.jpg';
/**
 * The desk's still: the current course, drawn from the painted scene at 1440×900 (the pine and bough where a desk puts
 * them). The phone keeps COURSE_STILL, whose tall crop matches the phone's course. The one still for both had drifted
 * from the desk's course (an older clubhouse, pond and pines): on a cold sign in the course faded in over it and the
 * whole picture seemed to grow and shift (owner, 2026-11-29: "it has to like resize").
 */
export const COURSE_STILL_WIDE = '/clubhouse/auth/course-arrival-wide.jpg';
/**
 * The still's pine and bough, cut from the painted course at 1440×900, each laid over the still in its own box, placed by
 * the same rules as the course's (fixed to the window, not the picture), so they match at any size. The pine is drawn to
 * its box's height, so the one picture serves the phone's pine too; the phone has no bough. Their
 * pictures overhang their boxes as the course's drawings do: the place is a share of the box, as measured.
 */
export const STILL_PINE = { href: '/clubhouse/auth/course-pine.webp', x: 0, y: 0, w: 75.35, h: 100 } as const;
export const STILL_BOUGH = { href: '/clubhouse/auth/course-bough.webp', x: 50.96, y: 0, w: 60.58, h: 63.33 } as const;
/** Where each still is drawn: auth.css's phone layout (`@media (max-width: 820px), (max-height: 500px) and (pointer: coarse)`) and its desk. */
export const STILL_PHONE_MEDIA = '(max-width: 820px), (max-height: 500px) and (pointer: coarse)';
export const STILL_DESK_MEDIA = '(min-width: 821px) and ((min-height: 501px) or (pointer: fine))';
/** The still this screen draws. */
export function stillForScreen(): string {
  return typeof window !== 'undefined' && window.matchMedia?.(STILL_PHONE_MEDIA).matches === false ? COURSE_STILL_WIDE : COURSE_STILL;
}

/**
 * The painted course, when its chunk is already here: the landing page fetches it while idle (ScenePreload), and the
 * sign in then renders it directly, in the route's first frame, with no fade-in. Through next/dynamic it went through a
 * Suspense fallback first even with the chunk loaded, so the daytime still under it showed for a beat (WebKit film,
 * 2026-11-12: 110ms, then the course). A module value, so the landing's preload and the sign in's SceneMount share it.
 */
let scene: typeof GolfScene | null = null;

export function preloadedScene(): typeof GolfScene | null {
  return scene;
}

export function markScenePreloaded(mod: { GolfScene: typeof GolfScene }): void {
  scene = mod.GolfScene;
}
