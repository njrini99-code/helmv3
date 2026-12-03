/**
 * A centred dialog grows from what opened it (motion audit 2026-12-03, Lane 5, section 5.5): its panel scales from 0.96
 * to 1 over the base beat on the iOS curve (controls.css `ch-pop`) about the point where the control that opened it
 * sits, so the dialog reads as coming out of that button, as a macOS sheet or an iPadOS popover-to-sheet does. Opened
 * with no control under it (a keyboard shortcut), it grows from its own centre.
 *
 * The origin is measured after `showModal()`, while the panel is paused at its first keyframe (useDialogLifetime holds
 * the rise two frames): it is drawn at scale 0.96 about its centre then, so its box is shrunk but its centre is where its
 * laid-out centre is. The size is read from `offsetWidth` / `offsetHeight`, which a transform does not change.
 */

/** The farthest an origin may sit outside the panel, as a share of its size: a control at the far edge of a wide window
 * still reads as the source, and the panel never drifts more than 4% of its own size (0.04 x its size from its centre)
 * on the way in. */
const REACH = 0.5;

export interface ChPanelBox {
  /** The panel's centre on screen. */
  cx: number;
  cy: number;
  /** Its laid-out size, before any transform. */
  w: number;
  h: number;
}

/**
 * The panel's `transform-origin`, in px from its own top left, for a trigger centred at (`x`, `y`) on screen; `null`
 * (grow from the centre) with no trigger or a panel with no size.
 */
export function chDialogOrigin(trigger: { x: number; y: number } | null, box: ChPanelBox): string | null {
  if (!trigger || !(box.w > 0) || !(box.h > 0)) return null;
  const left = box.cx - box.w / 2;
  const top = box.cy - box.h / 2;
  const clamp = (v: number, size: number) => Math.min(size * (1 + REACH), Math.max(-size * REACH, v));
  const x = Math.round(clamp(trigger.x - left, box.w));
  const y = Math.round(clamp(trigger.y - top, box.h));
  return `${x}px ${y}px`;
}

/**
 * Sets `surface`'s transform-origin to `trigger`'s centre, or clears it (the stylesheet's centre) when there is none.
 * Called on every open, so an origin from an earlier opening never carries over.
 */
export function chGrowFrom(surface: HTMLElement, trigger: Element | null): void {
  // A dialog that stays mounted (an action sheet whose surface is the dialog) still holds the last opening's origin:
  // dropped before measuring, so the first frame is scaled about its centre.
  surface.style.removeProperty('transform-origin');
  let origin: string | null = null;
  if (trigger?.isConnected) {
    const t = trigger.getBoundingClientRect();
    const r = surface.getBoundingClientRect();
    origin = chDialogOrigin(
      t.width || t.height ? { x: t.left + t.width / 2, y: t.top + t.height / 2 } : null,
      { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: surface.offsetWidth, h: surface.offsetHeight },
    );
  }
  if (origin) surface.style.transformOrigin = origin;
  else surface.style.removeProperty('transform-origin');
}
