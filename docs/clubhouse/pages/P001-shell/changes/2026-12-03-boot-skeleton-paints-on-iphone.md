# P001-shell — Changelog

## 2026-12-03 — The loading screen shows on an iPhone

```text
Design package: none (first-load fix, iPhone)
PR/commit: agent/boot-skeleton-paints-on-iphone
Contract IDs: none new (A15's splash hide and swap audit F-30's boot frame unchanged)
Actions: none
Data impact: none (no migration, no loader change)
Held items: none
```

### Changed

- `shell/BootPaintCue.tsx` (new): a canvas drawn at 0 by 0, with nothing
  on it, that `app/golf/loading.tsx` puts after the boot skeleton.
- `app/golf/loading.tsx`: after the skeleton, the paint cue, then
  `SplashHide` (A15), which until now ran only once the dashboard layout
  had resolved.
- `route-loading-shell.test.tsx`: the boot screen carries the cue, counted
  as content by WebKit's rule and drawn at no size, after the skeleton,
  and the splash hide after the cue.

### Why

On an iPhone a cold open of Clubhouse showed the launch splash, then the
page; the boot skeleton never appeared, in the app or in Safari.

WebKit keeps a new page off screen (its layer tree stays frozen) until the
page is visually non-empty: more than 200 characters of text in a font that
has loaded, or more than 32 by 32 pixels of images, canvas or fixed-size SVG,
or until the whole page has loaded. The boot skeleton is coloured boxes,
which count for nothing, and the dashboard layout streams in behind it, so
WebKit waited for the whole page. In the app the splash stayed up the whole
time too: its inline hide sat in the dashboard layout, so it came only with
the page.

A canvas counts its own size (300 by 150 when it gives none) as soon as it
is in the page, whatever size CSS draws it at, so the cue lets WebKit paint
the skeleton the moment it arrives. The splash hide now sits after it, and
its two frames are frames with the skeleton on them.

### Verification

- `route-loading-shell.test.tsx`: the two new cases fail on main.
- To confirm on a phone after release: a cold open of the app shows the
  splash, then the skeleton, then Home, instead of the splash until Home.
