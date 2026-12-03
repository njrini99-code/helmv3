# P011-rounds — Changelog

## 2026-12-03 — Rounds: the owner's motion picks MO-1 to MO-4 (option A of each)

```text
Design package: motion options 2026-12-03 (~/helm-audit-runs/2026-12-03-design-options/motion.json), option A of MO-1..MO-4
PR/commit:      agent/motion-picks (built on #2729, since landed)
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-seen:rounds-counted:<player>, ch-seen:rounds-season:<player>:{avg,to-par,counted})
Held items:     none
```

### Changed

- **MO-1, Round posted.** Only once the write lands, the spinner's arc (54 px) closes into the ring (64 px) over the
  quick beat on the iOS curve (`ch-arrive` from `scale(0.84)`), then the tick draws as before (360 ms, 80 ms in, the
  success haptic on the ink). The round's strokes and to par are the sheet's own figure (`.ch-rt-subm__fig`), faded in
  with a 4 px rise over the base beat after the ring (never counted up); the whole sentence stays what VoiceOver reads,
  the figure is `aria-hidden`. The review opens by itself at 2.5 s or from View round review through one path,
  `chPushTo` (`lib/nav-motion.ts`): on a phone with motion on the sheet fades and the strokes travel into the review's
  hero over the push's 520 ms (E-6, `data-ch-share="round-score"`). The review is prefetched as the tick draws; a review
  that has not opened 4 s later brings the sheet back. Desk and Reduce Motion: no carry, a plain navigation (the desk's
  crossfade, Reduce Motion's 180 ms fade).
- **MO-2, holing out.** The hole strip's lit plate is its own element (`.ch-rt-strip__plate`) and slides to the next
  hole in play order on the thumb tween (base beat, iOS curve; `useSlidePlate`), only forward; a jump back or a shotgun
  wrap places it. A hole that gains its score settles in (`.ch-score` from 0.8 and clear over the release beat, iOS
  curve). Reduce Motion: the plate fades in at its hole and the score fades in. Animations off: nothing moves.
- **MO-3, the first view after a post.** A counted round new since this device last showed Rounds (per player,
  `screens/rounds/counted-rise.ts`) rises 8 px into its month over the base beat on the iOS curve while the rows after
  it and the months below ease down from where they stood; then the season average, its to par and the counted-rounds
  count roll their changed digits (`DigitRoll`, 280 ms, `persistKey`, 260 ms after). A first view on the device, a
  hydrating load, a failed read and a catch-up of more than three new rounds only record. Not-counted rounds appear in
  place. Reduce Motion: the round fades in over the quick beat and the digits show at once.
- **MO-4, the last unfinished round discarded.** Once the server confirms, the card keeps its frame: the round's content
  leaves as a list row does (0.96 and clear over the quick beat, ease-out) and "Ready when you are" rises 8 px over the
  base beat on the iOS curve, 120 ms in. Both stand in one grid cell (`.ch-rd-unf.is-swap`), so no height animates.
  Reduce Motion crossfades over the quick beat; Animations off swaps at once. No haptic is added (the toast's success is
  the one). When another unfinished round takes the card, the card swaps as before.

### Why

The owner picked option A of MO-1 to MO-6 (Rounds and Qualifiers motion, 2026-12-03). MO-5 and MO-6 are on P009
(`docs/clubhouse/pages/P009-qualifiers/changes/2026-12-03-motion-picks.md`); the shared pieces are in
`docs/clubhouse/changes/2026-12-03-motion-picks-shared.md`.

### Verification

- Render tests assert the WAAPI keyframes, durations, curves, delays and the Reduce Motion and Animations off paths:
  `track/__tests__/hole-strip-motion.test.tsx`, `__tests__/rounds-discard-last.test.tsx`,
  `__tests__/counted-rise.test.tsx`, `track/__tests__/posted-figure.test.tsx`, `lib/__tests__/push-to.test.tsx`;
  `posted-tick.test.ts` pins the ring's close.
- Not seen in Safari, the Simulator or on an iPhone (code-only session): the carry out of the top-layer dialog, the
  plate's slide on the strip and the rise's sibling push need the real iPhone. The review route has a `loading.tsx`: the
  carry needs the review itself in the push's first frame (it is fetched whole while the tick draws); a push that lands
  on the skeleton has no target and plays as a plain push.
