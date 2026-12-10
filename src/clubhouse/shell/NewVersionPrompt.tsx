'use client';

import { useEffect, useRef } from 'react';
import { useToast } from '../ui/Toast';
import { newVersionSeen, onNewVersion } from '../lib/new-version';

/** Long enough to be seen after a glance away; the clock stops while the page is hidden or the toast is held. */
export const NEW_VERSION_HOLD_MS = 120_000;

/**
 * "A new version of GolfHelm is ready", with Reload: shown once a page, when a deploy has landed while it was open (a new
 * service worker, or an old chunk or action that would not load and was not reloaded for the person: `lib/new-version.ts`).
 * A long-open tab and the iPhone app (which loads the live site) otherwise kept running the old code without knowing. It never
 * reloads by itself: the person may be mid-entry, so the choice is theirs.
 */
export function NewVersionPrompt() {
  const toast = useToast();
  const shown = useRef(false);
  useEffect(() => {
    const show = () => {
      if (shown.current) return;
      shown.current = true;
      toast({
        title: 'A new version of GolfHelm is ready',
        body: 'Reload to use it. Save anything you’re in the middle of first.',
        action: { label: 'Reload', run: () => window.location.reload() },
        holdMs: NEW_VERSION_HOLD_MS,
        replace: 'new-version',
      });
    };
    if (newVersionSeen()) show();
    return onNewVersion(show);
  }, [toast]);
  return null;
}
