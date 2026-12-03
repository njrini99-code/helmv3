# P003 — Changelog

## 2026-12-03 — "SG basis unknown" reaches the table, the panel and the phone

```text
Design package: none (failure state only; words in existing captions)
PR/commit:      agent/codex-stats-tooling
Contract IDs:   none new
Actions:        none new
Data impact:    none
Held items:     none
```

### Changed

- When the measured-rounds read fails (`sgBasisUnknown`), the desk's table, its default view, says "SG basis unknown" once, as a
  badge after the page caption's strokes gained line. The SG/rd column is too narrow for the badge. The cards keep theirs.
- The panel beside the table and the phone profile put "SG basis unknown" in the SG / round figure's captions. A phone row sorted
  by SG says it in its caption, in place of "SG a round", and in its accessible name.

### Why

- Codex review of PR #2719 (S10): only the cards showed the flag. The table, the panel and the phone drew a figure that may
  include scorecard estimates as an ordinary measured one.

### Verification

- `src/clubhouse/screens/roster/__tests__/sg-basis-unknown.test.tsx` (fails without the change), plus the Roster screen tests.
- No screenshots: a failure state the preview fixtures do not draw.
