# P002 — Changelog

## 2026-12-03 — Home: the latest round slides as it pages, and Open recap carries its score

```text
Design package: none (owner picks MO-13 A, MO-15 A, MO-7 B, 2026-12-03)
PR/commit:      agent/motion-nav
Contract IDs:   21601 (CH-2601), wording; 21604 (CH-2603) new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `CoachLatest` and Player Home's Latest: the round's parts sit in a `Swap kind="slide"` keyed by the round inside the
  card's frame, so paging slides the round 12 px the way it was paged; the sections under the card glide to their new
  places (`glideAfter=".ch-hm-sec"`). Reduce Motion: a 180 ms crossfade. Animations off: at once.
- "Open recap" carries the card's score (`data-ch-share="round-score"`, the card is `data-ch-share-scope`) into the
  review's hero over the push, and leaves the round's course, day and score for the review's skeleton
  (`carryTo` with `screens/home/latest-carry.ts`).
- `styles/home.css`: the card's gap and the player card's inset rules reach through the swap's wrappers, so the card
  lays out as before.
- A player's stats link from Home now pushes (MO-7, shared change).
- Motion and attributes only: Player Home's design is unchanged (approved for motion, not restyling).

### Verification

- `screens/home/__tests__/latest-round-motion.test.tsx`. Not checked on a device.
