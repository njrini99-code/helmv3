# P011 — Changelog

## 2026-12-12 — Rounds: search finds a round by its library course name

```text
Design package: none (Codex review fix)
PR/commit: agent/clubhouse-bug-fixes (#2841)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `RoundsLibrary.tsx` (`groupRounds`): the search matches the library course
  name as well as the name typed on the round.

### Why

- Codex flagged that a round filed under a library course was missing from
  search when you typed the name its "By course" group reads under.

### Verification

- `course-entry` and the Rounds vitest suites, `tsc` (fast), eslint.
