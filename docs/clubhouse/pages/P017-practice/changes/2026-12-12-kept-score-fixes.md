# P017 — Changelog

## 2026-12-12 — Practice: kept scores can't overwrite newer ones; Clear works offline

```text
Design package: none (Codex review fixes)
PR/commit: agent/clubhouse-bug-fixes (#2841)
Contract IDs: none
Actions: none added or removed
Data impact: none (no schema change)
Held items: none
```

### Changed

- `practice-scores.ts`: a score kept on the phone carries the time it was kept.
  When a newer score is already saved, the older one is refused (CH-17112)
  instead of overwriting it; a missing or invalid kept time is refused the same
  way. The phone also sends its clock at the moment it sends, so the server
  reads the kept time on its own clock and a phone with a slow clock can't lose
  a newer edit.
- `ScoreEntry.tsx`: passes the kept time, and Clear removes a score that was
  only kept on the phone.

### Why

- Codex flagged that a phone coming back online could replace a newer score
  with an older one, and that Clear did nothing to a phone-only score.

### Verification

- `practice-scores` and `run-picks` vitest suites, `tsc` (fast), eslint on the
  changed files.
