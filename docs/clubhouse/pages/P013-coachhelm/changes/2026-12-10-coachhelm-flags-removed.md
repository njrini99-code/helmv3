# P013 — Changelog

## 2026-12-10 — CoachHelm: four flags removed (Slice 0 copy on, Miss Compass on, reads and written reads deleted)

```text
Design package: feature-flag removal (owner: production runs what is newest)
PR/commit: agent/flags-w2-reads
Contract IDs: CH-13015, CH-13016, CH-13017, CH-13215, CH-13216, CH-13316 retired
Actions: setFocusFromCoachHelmRead and markCoachHelmRead removed
Data impact: nothing reads or writes golf_coach_reads, golf_coach_read_focus or golf_coach_read_feedback any more (tables left in place)
Held items: none
```

### Changed

- Slice 0 delivery (`coachhelm_reads_v1_copy`, on in production): the fold and
  the 3 open + 1 strength cap are the only behaviour, in every environment.
- The Miss Compass (`coachhelm_miss_compass_v1`) is on for every coach in Ask;
  `ChAskData.missCompass` is gone and Ask turns the gate on for any coach. A
  player's Ask keeps the plain drawing.

### Removed

- CoachHelm reads (`coachhelm_reads_v1`, never live): the analyst's card on the
  coach's file (`file/AnalystRead.tsx`), the Team reads page (`?view=team-reads`,
  `views/TeamReads.tsx`) and its link on the board, the player's own read on
  Your week, and the hiding of note and good-news rows on the board and file.
  `?view=team-reads` now lands on the board. Their codes are retired in the
  catalog.
- The model-written paragraph on a read (`coachhelm_reads_written_v1`).

### Why

- Production ran a different flag set from dev and preview. The reads stopped
  the old engine writing cards for a listed team while the board, the Hub card,
  What's new and the Monday brief still read only those cards, so they could
  not be turned on for everyone; the written paragraph called the model outside
  the CoachHelm budget.

### Verification

- Targeted vitest on every touched module, eslint on changed files,
  `npm run check:changed` and `npm run clubhouse:check`. Not seen in a browser.
