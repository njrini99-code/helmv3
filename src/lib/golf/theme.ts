'use client';

/**
 * ============================================================================
 * Fairway theme (light / dark / system) — GolfHelm
 * ----------------------------------------------------------------------------
 * The premium dark theme is a token re-skin (see the `.dark` block in
 * src/styles/design-tokens.css). This module owns the *preference*:
 *   • persist the user's choice (light | dark | system) device-locally,
 *   • resolve `system` against the OS `prefers-color-scheme`,
 *   • apply the resolved theme by toggling the `.dark` class on <html>
 *     (Tailwind darkMode:["class"]) + a `data-fw-theme` attribute,
 *   • keep it live: when the choice is `system`, follow the OS as it flips.
 *
 * No-FOUC: the class is set BEFORE first paint by `ThemeScript` (an inline
 * <script> in the golf dashboard layout that reads the SAME storage key). This
 * hook then keeps things in sync at runtime. Because the theme lives on the
 * <html> element as a class (not React state), there is no hydration mismatch
 * (#418) — SSR and client agree on the React tree regardless of the class.
 *
 * Device-local by design (localStorage, no per-user DB column) — matches the
 * other appearance prefs; honestly disclosed in the settings copy.
 * ========================================================================== */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { syncNativeAppearance } from '@/lib/native/helm-appearance';

export type GolfTheme = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'golf_theme';
export const DEFAULT_THEME: GolfTheme = 'system';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Mobile browser-chrome colour. `applyThemeColorMeta` reads the live
 * `--fw-color-canvas` token, so the chrome follows whatever value the token
 * holds. These hex values are only the fallback for when the token can't be
 * read. They are the token converted OKLCH → sRGB: light
 * oklch(0.93 0.03 82) = #f2e6d2, dark oklch(0.165 0.004 150) = #0d0f0d.
 * The native shell can't read CSS; its canvas is one switch,
 * config/native-canvas.json (this pair, or Clubhouse's page colours), written
 * into the AppCanvas colour asset, capacitor.config.ts and the splash images by
 * scripts/native-canvas.mjs. src/test/static/canvas-color-sync.test.ts fails
 * when a token and its copies drift apart. Without a theme-color the address
 * bar / status bar stayed at the UA default and framed a dark page in white
 * on iOS and Android.
 *
 * NOT expressed as a Next `viewport.themeColor` media query: that can only key
 * off the OS `prefers-color-scheme`, so an explicit light/dark choice held in
 * localStorage (which is the whole point of the picker) would disagree with the
 * chrome. Driving it from `applyTheme` means the meta always tracks the theme
 * the app actually resolved, however it was chosen.
 */
const THEME_COLOR = { dark: '#0d0f0d', light: '#f2e6d2' } as const;

function isTheme(v: unknown): v is GolfTheme {
  return v === 'light' || v === 'dark' || v === 'system';
}

/**
 * Point `<meta name="theme-color">` at the resolved canvas.
 * Tagged `data-fw-theme-color` so we only ever rewrite the tag we own and never
 * clobber one a framework/route added with its own `media` attribute.
 */
function applyThemeColorMeta(dark: boolean): void {
  let meta = document.head.querySelector<HTMLMetaElement>('meta[data-fw-theme-color]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.setAttribute('data-fw-theme-color', '');
    document.head.appendChild(meta);
  }
  meta.content = canvasColor(dark);
}

/**
 * The painted canvas colour for the resolved theme: the live
 * `--fw-color-canvas` value (read after the `.dark` class has been set), or
 * the hex fallback when the token is unavailable.
 */
function canvasColor(dark: boolean): string {
  try {
    const live = getComputedStyle(document.documentElement)
      .getPropertyValue('--fw-color-canvas')
      .trim();
    if (live) return live;
  } catch {
    // fall through to the static value
  }
  return dark ? THEME_COLOR.dark : THEME_COLOR.light;
}

/** The stored choice, or the default when unset/unreadable. */
export function readStoredTheme(): GolfTheme {
  if (typeof window === 'undefined') return DEFAULT_THEME;
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Does the OS currently prefer dark? (false on the server.) */
export function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(DARK_QUERY).matches;
}

/** Resolve a preference to a concrete light/dark for the current environment. */
export function resolveIsDark(theme: GolfTheme): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return systemPrefersDark();
}

/**
 * Toggle the `.dark` class + `data-fw-theme` on <html> to match `theme`, and
 * keep the mobile browser-chrome colour in step. Single funnel: every runtime
 * path (picker, OS flip while on `system`, cross-tab sync, hydrate) goes
 * through here, so the chrome can't drift from the painted canvas.
 */
export function applyTheme(theme: GolfTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const dark = resolveIsDark(theme);
  root.classList.toggle('dark', dark);
  root.setAttribute('data-fw-theme', dark ? 'dark' : 'light');
  applyThemeColorMeta(dark);
  // MOT-14: the native bounce/canvas colour follows the app's choice too.
  syncNativeAppearance(theme);
}

/**
 * Swap themes as an eased cross-fade instead of a hard cut.
 *
 * Flipping ~40 custom properties at once repaints every surface on the same
 * frame, which reads as a camera flash — the jarring part is that background,
 * text, borders and shadows all arrive instantly and together. Two mechanisms,
 * best-first:
 *
 *  1. View Transitions API — snapshots the old frame and cross-dissolves the
 *     whole document to the new one. This is the only approach that can also
 *     ease things CSS transitions cannot reach (box-shadow colour stops,
 *     gradients, SVG fills), so the entire UI moves as one piece.
 *  2. Fallback — a `data-fw-theme-anim` attribute for the duration of the swap;
 *     globals.css uses it to transition background/border/text colour. Coarser
 *     (gradients still cut) but far better than nothing.
 *
 * Reduced-motion callers get the instant path: a full-screen dissolve is exactly
 * the kind of large-area motion that setting exists to suppress.
 *
 * So does a swap while a route transition is in flight (motion audit 2026-12-03, task 9): a second view transition
 * would skip the one running (the page would land mid-push), and the dissolve would fight the page's own slide. A
 * theme chosen mid-push lands at once instead; see `routeTransitionInFlight`.
 */
export function applyThemeAnimated(theme: GolfTheme): void {
  if (typeof document === 'undefined') return;

  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  type WithVT = Document & { startViewTransition?: (cb: () => void) => unknown };
  const doc = document as WithVT;

  if (reduced || routeTransitionInFlight()) {
    applyTheme(theme);
    return;
  }

  if (typeof doc.startViewTransition === 'function') {
    doc.startViewTransition(() => applyTheme(theme));
    return;
  }

  const root = document.documentElement;
  root.setAttribute('data-fw-theme-anim', '');
  applyTheme(theme);
  window.setTimeout(() => root.removeAttribute('data-fw-theme-anim'), 420);
}

/**
 * Is a page transition running now? `document.activeViewTransition` (where the engine has it), else a running animation
 * on a `::view-transition` pseudo, else Clubhouse's own hand-drawn push or pop, which marks the root
 * `data-ch-arriving` / `data-ch-pushing` while it moves (clubhouse/lib/nav-motion.ts).
 */
export function routeTransitionInFlight(doc: Document = document): boolean {
  if ((doc as Document & { activeViewTransition?: unknown }).activeViewTransition) return true;
  if (doc.querySelector('[data-ch-arriving], [data-ch-pushing]')) return true;
  const all = typeof doc.getAnimations === 'function' ? doc.getAnimations() : [];
  return all.some((a) => {
    const pseudo = (a.effect as (AnimationEffect & { pseudoElement?: string | null }) | null)?.pseudoElement;
    return typeof pseudo === 'string' && pseudo.startsWith('::view-transition') && a.playState === 'running';
  });
}

// ---------- External store (cross-component sync, like appearance prefs) ----------

let cachedTheme: GolfTheme = DEFAULT_THEME;
const listeners = new Set<() => void>();
let wired = false;

function notify() {
  listeners.forEach((l) => l());
}

/** Read storage + apply, and wire the OS + cross-tab listeners once. */
function hydrateOnce() {
  if (typeof window === 'undefined') return;
  const stored = readStoredTheme();
  if (stored !== cachedTheme) {
    cachedTheme = stored;
    notify();
  }
  // Re-apply on hydrate so a `system` choice reflects the live OS value even if
  // the inline pre-paint script and React mount straddle an OS flip.
  applyTheme(cachedTheme);

  if (wired) return;
  wired = true;

  // Follow the OS while the choice is `system`.
  const mq = window.matchMedia(DARK_QUERY);
  const onSystemChange = () => {
    if (cachedTheme === 'system') applyTheme('system');
  };
  // Safari <14 only supports addListener.
  if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
  else mq.addListener(onSystemChange);

  // Cross-tab: mirror a change made in another tab.
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY) {
      cachedTheme = readStoredTheme();
      applyTheme(cachedTheme);
      notify();
    }
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot() {
  return cachedTheme;
}

function getServerSnapshot() {
  return DEFAULT_THEME;
}

/**
 * Read + set the theme preference. `theme` is the stored choice; `setTheme`
 * persists it, applies it immediately, and syncs every subscriber.
 */
export function useGolfTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Hydrate on first mount (post-render, so SSR + hydration both used DEFAULT
  // and agree). `hydrateOnce` reads storage, applies the class, and wires the
  // OS + cross-tab listeners exactly once (guarded internally).
  useEffect(() => {
    hydrateOnce();
  }, []);

  const setTheme = useCallback((next: GolfTheme) => {
    cachedTheme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore — device-local, non-critical
    }
    // Animated only on a DELIBERATE user swap. The other callers of applyTheme
    // (hydrate, OS flip, cross-tab sync) stay instant on purpose: cross-fading
    // a theme the user did not just click reads as a glitch, and animating on
    // hydrate would dissolve the page on every hard load.
    applyThemeAnimated(next);
    notify();
  }, []);

  return { theme, setTheme, isDark: resolveIsDark(theme) } as const;
}
