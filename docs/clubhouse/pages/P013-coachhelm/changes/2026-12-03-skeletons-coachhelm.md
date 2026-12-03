# P013 — Changelog

## 2026-12-03 — CoachHelm's other pages wait in their own shape

```text
Design package: none (Clubhouse placeholders audit, 3 Dec 2026, item 17)
PR/commit:      claude/ch-placeholders-skeletons
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `views/TrackRecord.tsx`: `TrackRecordSkeleton`, the page's own frame and head over its two
  columns of cards (the season and its levels; the families and the corrections). The frame
  in waiting carries no CH-13960 and no title id. The page now imports its own sheet
  (`coachhelm-track.css`), as the Monday brief does, so the skeleton is styled on a first load.
- `views/MondayBrief.tsx` and `styles/coachhelm-brief.css`: `MondayBriefSkeleton`, the page's
  own frame and head over the split it lands in (the week's lead; the players' rows). A row in
  waiting has the row's grid (`.ch-hmb-row__sk`).
- `CoachHelmSkeleton.tsx` (`CoachHelmRouteSkeleton`, the route's loading): for a coach, the
  Track record, the Monday brief, a read and a player's file each draw their own skeleton from
  the address; any other view is the board's. For a player, a read draws the read's page.
- `routes/coachhelm.tsx`: each of those pages' Suspense draws the same skeleton, chained
  (`data-skel="chained"`), so there is one shape and no second fade. `FileSkeleton` and
  `ReadSkeleton` take `chained`. The general `CoachHelmSkeleton` is no longer a fallback here.
- The preview's Track record and Monday brief loading states draw the new skeletons.

### Why

- Clubhouse placeholders audit (owner approved 3 Dec 2026): these pages waited on the board's
  shape, then a second skeleton, then the page.

### Verification

- `__tests__/coachhelm-sub-view-skeletons.test.tsx`: each skeleton's frame and parts, chained
  only from the Suspense, the route's loading per address and role, and the route's fallbacks.
- With a flagged page's flag off, loading.tsx still draws that page's shape (it cannot read the
  flag) and the board lands in its place; not covered by a browser run.
- Screenshots: none taken (no local build); behavior covered by unit tests.
