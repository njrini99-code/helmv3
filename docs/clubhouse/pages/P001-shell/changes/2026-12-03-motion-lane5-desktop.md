# P001-shell — Changelog

## 2026-12-03 — Desk motion: the palette in 100 ms, the rail 110 out and 180 in, hovers at once

```text
Design package: none (motion audit 2026-12-03, lane 5: desktop polish; section 11, decision 1)
PR/commit:      agent/motion-l5
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none; no browser run (no dev server for this lane)
```

### Changed

- Palette (`shell/command/Palette.tsx`): `pop="palette"` on the shared Modal. The panel opens within
  100 ms (`--ch-dur-palette`) from 0.98 and clear with its dim; the field and rows never move; it
  closes over 110 ms on ease-out; focus stays in the field. `ch-cmd-panel` and `ch-cmd-dialog` name
  what moves for the motion judge. Reduce Motion fades it over 180 ms.
- Rail fold (`styles/shell.css`, "The folding sidebar"): the words, brand word, avatar and group rule
  leave over 110 ms on ease-out and arrive over 180 ms on the iOS curve; the chevron turns over 180 ms;
  the width still snaps (MOT-11), so only transform and opacity move.
- Sidebar hovers: rows, the team switch and the account key light in the first frame under a fine
  pointer and let go over about 150 ms; the account key's wash is an opacity layer. The team
  switcher's options stay instant both ways, as a menu's do.

Cross-page detail: `docs/clubhouse/changes/2026-12-03-motion-lane5-desktop.md`.
