'use client';

import { usePhoneImmersive, usePhoneTabsHidden } from '../../../shell/phone-chrome';

/**
 * New round's phone chrome while it loads: no tab bar, and immersive, as the setup page holds them (RoundSetup). Held from
 * the first paint, so the tab bar doesn't show under the loading page and drop out when the form lands (PMAC-03). Both are
 * counts, so the skeleton handing over to the page keeps them held through the swap.
 */
export function SetupPhoneChrome() {
  usePhoneTabsHidden(true);
  usePhoneImmersive(true);
  return null;
}
