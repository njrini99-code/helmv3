'use client';

import { useEffect } from 'react';
import { isNativeApp } from '@/lib/utils/capacitor';
import { chMotionModeNow } from '../lib/reduced-motion';

/**
 * NA-4 (owner pick, 3 Dec 2026): in the iOS app a tap on the status bar scrolls the topmost scroller to its top, as every
 * iOS screen does. The WebView's own status-bar tap only scrolls the document, and a pushed screen (`.ch-pscreen`, a fixed
 * layer) or a sheet (`dialog`) scrolls inside its own element, so on a long profile or thread nothing happened.
 *
 * `@capacitor/status-bar` (compiled into the app: ios/App/CapApp-SPM/Package.swift) sends a window `statusTap` event for
 * exactly this, so it needs no native change. What scrolls, in the order the swipe-back guard reads overlays
 * (components/native/NativeSwipeBackBridge.tsx): an open sheet or dialog first, else the top pushed screen that is not
 * covered (a covered one is `inert` and never moves). With neither, the page is the document, which the WebView already
 * takes to the top itself (Capacitor's tap handler calls UIKit's), so nothing is added there.
 *
 * Never while a round is being tracked (the shot screen does not scroll; the routes GolfBridgeViewController treats as
 * tracking), and never while the keyboard is up (iOS's own rule). Motion on: a smooth scroll; Reduce Motion or Animations
 * off: a jump, as the strip's retap does. No haptic: iOS gives none.
 */

/** The overlays the swipe-back guard counts as open, the topmost last in document order. */
const OPEN_OVERLAY = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], dialog[open], [data-vaul-drawer][data-state="open"]';
/** Round entry: new round and continue round (GolfBridgeViewController.isTrackingRoute). */
const TRACKING = /\/golf\/dashboard\/rounds\/(new|continue)(\/|$)/;
const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

function scrolls(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight + 1) return false;
  const y = getComputedStyle(el).overflowY;
  return y === 'auto' || y === 'scroll';
}

/** The keyboard is up: the app's shell says so (CapacitorProvider's `body.keyboard-open`), or a field has focus. */
export function keyboardUp(doc: Document = document): boolean {
  if (doc.body?.classList.contains('keyboard-open')) return true;
  const active = doc.activeElement;
  return active instanceof Element && active.matches(EDITABLE);
}

/**
 * The element a status-bar tap scrolls, or null: the page's own document (the WebView's), a tracked round, the keyboard
 * up, or a layer with nothing scrolled or scrollable. Inside the layer, the scroller already scrolled wins, else the
 * first that can scroll, in document order.
 */
export function statusTapTarget(doc: Document = document): HTMLElement | null {
  if (TRACKING.test(doc.location?.pathname ?? '')) return null;
  if (keyboardUp(doc)) return null;
  const overlays = Array.from(doc.querySelectorAll<HTMLElement>(OPEN_OVERLAY));
  const screens = Array.from(doc.querySelectorAll<HTMLElement>('.ch-pscreen')).filter((s) => !s.closest('[inert]'));
  const layer = overlays.at(-1) ?? screens.at(-1) ?? null;
  if (!layer) return null;
  const candidates = [layer, ...Array.from(layer.querySelectorAll('*'))].filter(scrolls);
  return candidates.find((el) => el.scrollTop > 0) ?? candidates[0] ?? null;
}

/** Scrolls the topmost scroller to its top: smoothly with motion on, at once otherwise. False when there was none. */
export function scrollTopmostToTop(doc: Document = document): boolean {
  const el = statusTapTarget(doc);
  if (!el) return false;
  el.scrollTo({ top: 0, behavior: chMotionModeNow() === 'full' ? 'smooth' : 'instant' });
  return true;
}

/** Listens for the app's status-bar tap while the Clubhouse is mounted. Nothing on the web: Safari has no such event. */
export function useStatusTapToTop(): void {
  useEffect(() => {
    if (!isNativeApp()) return;
    const onTap = () => void scrollTopmostToTop();
    window.addEventListener('statusTap', onTap);
    return () => window.removeEventListener('statusTap', onTap);
  }, []);
}

/** Mounted once by the shell (ClubhouseShell). */
export function StatusTapToTop(): null {
  useStatusTapToTop();
  return null;
}
