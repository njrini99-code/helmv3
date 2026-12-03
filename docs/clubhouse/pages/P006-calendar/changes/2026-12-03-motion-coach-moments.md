# P006-calendar — Changelog

## 2026-12-03 — Practice hours: a cleared warning leaves, and what changed is washed (MO-17)

```text
Design package: motion options 2026-12-03 (motion-2), MO-17 option A, owner pick
PR/commit:      agent/motion-coach
Contract IDs:   61608 (CH-6607)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- A player's warnings go through `ListPresence`, keyed by which warning they are (`flagKeys`), never their place, so the
  one that cleared is the one that leaves while the rest close up.
- The warnings row (desk) and list (phone) stay mounted; `hours.css` hides them once empty, so the last warning leaves
  like any other.
- The day's cell (desk and phone) and the event's line take the 520 ms changed-wash, an opacity layer
  (`.ch-hrs-wash`).
- Calendar's swaps (CH-6604 to CH-6606) now crossfade over 180 ms under Reduce Motion (the shared `Swap` change).

### Why

With hours rules the coach must be sure which warning cleared; before, the flag, the tint and the line all changed in
one frame among many numbers.

### Verification

- `hours-cleared-warning.test.tsx` (new): first paint, the leaving flag (and only it), the washes and their 520 ms hold,
  Animations off, the keys, the CSS. `practice-hours.test` and the hours unit tests pass.
- Code only (machine constraint for this lane): no browser or device check; no screenshots were taken.
