/**
 * Lets an iPhone put the boot skeleton on screen as soon as it arrives.
 *
 * WebKit keeps a new page off screen (its layer tree stays frozen) until the page counts as visually non-empty: more
 * than 200 characters of text in a font that has already loaded, or more than 32 by 32 pixels of images, canvas or
 * fixed-size SVG. Or until the whole page has loaded. A skeleton is coloured boxes, which count for nothing, and the
 * dashboard layout streams in behind it, so on an iPhone (Safari and the app) the boot skeleton never showed: the
 * screen kept the launch splash, or the last page, until the server had sent the whole page.
 *
 * A canvas counts its own size (300 by 150 when it gives none) the moment it is in the page, whatever size CSS draws it
 * at, so this one, drawn at 0 by 0 and with nothing drawn on it, tells WebKit the loading screen is ready to show. It
 * sits after the skeleton, so the skeleton is whole when it first paints. Other browsers paint as the page streams in
 * and pass over it. Server-safe: no hooks.
 */
export function BootPaintCue() {
  return (
    <canvas
      aria-hidden="true"
      data-ch-boot-paint=""
      style={{ position: 'fixed', top: 0, left: 0, width: 0, height: 0, pointerEvents: 'none' }}
    />
  );
}
