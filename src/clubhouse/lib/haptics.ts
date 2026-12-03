import { isNativeApp, selectionChanged, selectionEnd, selectionStart, triggerHaptic, triggerSelectionHaptic } from '@/lib/utils/capacitor';
import { areHapticsEnabled } from '@/lib/utils/haptics-pref';

/**
 * Clubhouse haptic grammar: the one map (D-70, codified by the motion audit 2026-12-03; `.claude/rules/clubhouse.md`).
 * Every call is fire-and-forget and a no-op on the web, when the user turned haptics off, or when the bridge fails.
 *
 * A call names a moment's kind from CH_HAPTICS, never a raw impact: this file is the only one that reaches the native
 * bridge (`src/clubhouse/__tests__/motion-haptics.test.ts` holds that), so a bare impact() cannot be written. Nothing
 * fires on scroll, hover, navigation or a network drop, and every other tap is silent. One haptic per moment.
 *
 * Signature (Core Haptics) patterns are not used here: they are not approved for product flows until the owner's
 * on-device pass.
 */
export const CH_HAPTICS = {
  /** Selection tick: a picker, a segment, a switch, a choice, a checkbox; a scrub's detents go through hapticScrub. */
  select: { native: 'selection', for: 'a picker, segment, switch, choice or checkbox changing' },
  /** Light impact: a primary button (and its shortcut), a threshold crossing (a pull passing its trigger, a long press), a drag pick-up. */
  press: { native: 'light', for: 'a primary button, a threshold crossing or a drag pick-up' },
  /**
   * Medium impact: a drag-drop commit (a sheet dragged shut settling at a stop, a shot logged, a dragged item dropped).
   * The app's pull to refresh passing its trigger still rides it (CH-1709); under the map it is a threshold crossing,
   * `press`, which the shell's pull to refresh moves to.
   */
  commit: { native: 'medium', for: 'a drag-drop commit' },
  /** A write that landed: Post, Save, Import, Publish, Send, Share, Assign, Got it. */
  success: { native: 'success', for: 'saved, posted or sent' },
  /** A confirmed destructive action: Remove, Delete, Discard, Dismiss, and a refused retry while offline. */
  warning: { native: 'warning', for: 'a confirmed destructive action' },
  /** A rejected or failed action: a write, import or sync that failed. */
  error: { native: 'error', for: 'a rejected or failed action' },
} as const satisfies Record<string, { native: 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'error'; for: string }>;

/** A haptic moment's kind. There is no bare impact: a light or medium tap is `press` or `commit`, chosen by the moment. */
export type ChHaptic = keyof typeof CH_HAPTICS;

let lastSelectAt = 0;

/** Selection ticks are repeatable, but not faster than the eye can follow. */
function selectTickDue(): boolean {
  const now = Date.now();
  if (now - lastSelectAt < 40) return false;
  lastSelectAt = now;
  return true;
}

export function haptic(kind: ChHaptic): void {
  if (!isNativeApp() || !areHapticsEnabled()) return;
  const native = CH_HAPTICS[kind]?.native;
  if (!native) return;
  const run = async () => {
    if (native === 'selection') {
      if (!selectTickDue()) return;
      await triggerSelectionHaptic();
      return;
    }
    await triggerHaptic(native);
  };
  // A device or build without the haptics plugin: no tick, nothing to report.
  run().catch(() => {});
}

/**
 * A continuous scrub (a slider's thumb, CH-1708): `start` as the finger lands warms the Taptic Engine, so the first
 * detent isn't late, `step` ticks each detent crossed (the same selection tick, at most every 40ms), `end` lets the
 * engine idle again. UIKit's selection generator, through the bridge's selectionStart/Changed/End. Native only and
 * preference-gated, like every haptic here.
 */
export function hapticScrub(phase: 'start' | 'step' | 'end'): void {
  if (!isNativeApp() || !areHapticsEnabled()) return;
  if (phase === 'step' && !selectTickDue()) return;
  const run = phase === 'start' ? selectionStart : phase === 'step' ? selectionChanged : selectionEnd;
  // As above: a missing plugin only means no tick.
  run().catch(() => {});
}
