# P001 — Changelog

## 2026-12-03 — Shell: a pushed screen can carry its row's figure, and swaps fade under Reduce Motion

```text
Design package: none (owner picks MO-11 A, MO-15 A, MO-7 B, 2026-12-03)
PR/commit:      agent/motion-nav
Contract IDs:   11610 (CH-1610), 11616 (CH-1616), wording
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `shell/PhoneScreen.tsx`: opt-in `share` flies the figure the opening row marked (`data-ch-share`) over the screen's
  own slide, 520 ms on the iOS curve, the ghost standing one above the screen; a finger, the screen leaving, Reduce
  Motion or Animations off end or skip it (11610).
- `styles/shell.css`: a pushed screen's target figure waits hidden while its flight runs, as a route's does.
- `ui/Swap.tsx`: Reduce Motion crossfades over 180 ms instead of swapping at once; opt-in `glideAfter` (11616).
- `lib/nav-motion.ts`: Stats' `?player=` is a page of its own, so it pushes and pops.

### Verification

- `shell/__tests__/phone-screen-share.test.tsx`, `ui/__tests__/Swap-reduced-glide.test.tsx`,
  `lib/__tests__/nav-motion-stats-player.test.ts`. Cross-page entry: `docs/clubhouse/changes/2026-12-03-motion-nav-shared.md`.
  Not checked on a device.
