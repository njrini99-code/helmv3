# P009 — Changelog

## 2026-12-03 — Qualifiers: the owner's motion picks MO-5 and MO-6 (option A of each)

```text
Design package: motion options 2026-12-03 (~/helm-audit-runs/2026-12-03-design-options/motion.json), option A of MO-5, MO-6
PR/commit: agent/motion-picks (built on #2729, since landed)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- **MO-5, a re-read that moves a player across a line.** The moved row's rank chip says what the move means
  (`rank-slide.ts` `lineCrossing`): "In on score" or "In the travel five" (gain), "Below the top-score line" or "Below the
  travel cut" (loss), or "Tied at the line" (ink, the coach decides). Only for the coach and the player's own row, and
  never once the squad is confirmed. The row takes the gain or loss tint for a moment (`CrossWash`: shown, held the
  reveal beat, faded on the reveal beat with `ch-out`, opacity only); it rides the row's slide. Animations off: only the
  chip says it.
- **MO-6, your standing carries in.** The list card's to-par plate and the plate in "You vs the line" share a key per
  qualifier (`viewerStandingShare`), so the plate travels into the qualifier's page over the push's own 520 ms on the
  iOS curve (E-6). The ghost reads its figure from `data-ch-share-text` (never a digit roll's columns) and carries the
  plate's ground, corners and padding. Nothing is marked without a figure (no rounds in) or when the tie rule didn't
  load (Q15: the page may order a tie differently). Desk and Reduce Motion: a plain navigation.

### Why

The owner picked option A of MO-1 to MO-6 (2026-12-03). MO-1 to MO-4 are on P011.

### Verification

- `__tests__/rank-crossing.test.tsx` (the words, tones, confirmed and tie cases, the wash) and
  `__tests__/standing-carry.test.tsx` (the key on both plates, nothing without a figure, the flight's 520 ms, iOS curve,
  transform and opacity, the plate's ground). Not seen in Safari or on an iPhone. The qualifier route has a
  `loading.tsx`: a push that lands on the skeleton (the page not yet fetched) has no "You vs the line" and plays as a
  plain push.
