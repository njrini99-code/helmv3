# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Motion picks: the shared pieces MO-1, MO-3 and MO-6 lean on

```text
Design package: motion options 2026-12-03 (~/helm-audit-runs/2026-12-03-design-options/motion.json), option A
PR/commit:      agent/motion-picks (built on #2729, since landed)
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- **`lib/nav-motion.ts`.** `chPushTo(source, go, { replaced })` (new): a drill-in the code makes, played as a tapped one
  (a push on a phone with motion on, a crossfade otherwise), taking the shared figure from inside `source`. `replaced`
  (the move replaces its history entry, J-4): the copy beneath is the slide's only, never kept in `unders` for a swipe
  back, and `grabPush` will not take it. `pageLayer` leaves dialogs out of a page copy (a top-layer dialog would draw
  inline in it).
- **`lib/share-morph.ts`.** A ghost reads its figure from `data-ch-share-text` when the element draws more than its
  figure (a digit roll's columns), is sized as a border box, and copies the figure's plate (background, corners, shadow,
  padding, alignment) so a to-par plate travels whole. A bare figure has none of those, so it travels as before.
- **`ui/DigitRoll.tsx`.** `persistKey` (once per new value since the last view on this device, through
  `useChangedValue`), `delay` (a first roll waits, `fill: backwards`), and `point` (the decimal point in `.ch-num__pt`, as
  `withPointSpan` sets it).
- **Doctrine.** `.claude/rules/clubhouse.md` and `docs/clubhouse/CHECKLIST_TEMPLATE.md` name the Rounds season figures
  (average, to par, counted rounds) among the named figures that may roll; `motion-durations-pinned.test.ts` pins it.

### Why

The owner's picks MO-1, MO-3 and MO-6 (option A). Page entries: P011 and P009 `changes/2026-12-03-motion-picks.md`.

### Verification

- `lib/__tests__/push-to.test.tsx`, `lib/__tests__/share-morph.test.ts`, `ui/__tests__/DigitRoll.test.tsx`,
  `screens/rounds/__tests__/counted-rise.test.tsx`, `screens/qualifiers/__tests__/standing-carry.test.tsx`. Not seen
  in Safari or on an iPhone.
