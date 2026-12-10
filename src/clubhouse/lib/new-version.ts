import { NEW_VERSION_EVENT } from '@/lib/recovery/boot-recovery-source';

/**
 * A new version of GolfHelm is out and this page is still running the old one. Two things tell it:
 * - `worker`: the service worker (public/sw.js, stamped per deploy) installed a new version over the one controlling the page
 *   (`useServiceWorker`'s `onUpdateAvailable`, wired in shell/OfflineSync).
 * - `stale-asset`: a chunk or server action of the old build failed to load and the boot coordinator did not reload the page
 *   on its own (unsaved or unknown work, or its budget spent: `lib/recovery/boot-recovery-source.ts`).
 * Either way `NewVersionPrompt` offers a Reload, once. The flag on `window` keeps it for a prompt that mounts after the event.
 */
export type ChNewVersionReason = 'worker' | 'stale-asset';

export function announceNewVersion(reason: ChNewVersionReason = 'worker'): void {
  if (typeof window === 'undefined') return;
  if (!window.__helmNewVersion) window.__helmNewVersion = reason;
  window.dispatchEvent(new CustomEvent(NEW_VERSION_EVENT, { detail: { reason } }));
}

/** Whether a new version was already seen before the caller listened. */
export function newVersionSeen(): boolean {
  return typeof window !== 'undefined' && window.__helmNewVersion != null;
}

/** Calls `fn` each time a new version is announced; returns the unsubscribe. */
export function onNewVersion(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(NEW_VERSION_EVENT, fn);
  return () => window.removeEventListener(NEW_VERSION_EVENT, fn);
}

/** How often a long-open page asks the service worker for a new version (a client-side navigation never does). */
export const CH_UPDATE_CHECK_MS = 30 * 60_000;
