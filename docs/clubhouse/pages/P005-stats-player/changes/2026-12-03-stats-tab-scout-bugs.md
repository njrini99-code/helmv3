# P005 — Changelog

## 2026-12-03 — "200+" counts everything from 200 yards; a coach's first-run card; a scrubbed round without strokes gained

```text
Design package: none (bug fixes from the Stats tab scout)
PR/commit: agent/stats-bugs
Contract IDs: none (no state, code or action added)
Actions: none
Data impact: GolfStats gains girPct200Plus and approachProx200Plus (computed in the shared calculator); ChProfileRound gains optional sgTracked. No table, column or read added
Held items: none
```

### Changed

- "200+" (the phone Approach card's rail, Game detail's greens-by-distance
  and finish ladders) read `girPct200_225 ?? girPct225Plus`, so whenever the
  200–225 band had a shot every approach from 225 and out was dropped. The
  shared calculator now also returns `girPct200Plus` (made and attempts of
  both bands summed) and `approachProx200Plus` (both bands' green-hit finishes
  averaged together), and all three "200+" rows read them. The separate
  200–225 and 225+ fields, and More detail's table that lists them, are
  unchanged. This closes the "200+ reads the 200 to 225 band" gap the
  2026-10 pass left open.
- A coach opening a player with no rounds read the player's own first-run
  card ("Your stats start with your first round"). A coach now reads
  "{First name}’s stats start with their first round" and "When {First name}
  finishes a round with shot tracking, this page fills in: their scoring
  average, …". The player's copy is unchanged.
- Scrubbing the scoring chart to a round with no strokes gained printed
  "— SG". A round the coverage policy left out (S3) now reads "Tracked 11 of
  18", Home's words; any other round without strokes gained reads "No
  strokes gained for this round". The loader runs the profile's rounds
  through `sgAsCounted` with the policy read it already had
  (`ownRes.sgEarly`), so each row can carry `sgTracked`, as Home's cards do.
  No new read.

### Why

- Stats tab scout (2026-12-03), bugs 1, 2 and 5.

### Verification

- `src/lib/utils/__tests__/gir-200-plus.test.ts`: 210 yd hit, 240 yd hit,
  250 yd missed reads 2 of 3 (not 100, not 75); finishes average both bands;
  225+ alone and no 200+ shots.
- `screens/stats/__tests__/tab-scout-fixes.test.tsx` 1, 2 and 5: the phone
  rail and both Game detail ladders read the combined band; the coach's
  first-run heading and body; `scrubSgWords` (no strokes gained, and
  "Tracked N of 18/9"). `sgAsCounted` itself is covered by
  `data/__tests__/sg-tracked.test.ts`.
- Screenshots: none taken (code-only pass, no local server).
