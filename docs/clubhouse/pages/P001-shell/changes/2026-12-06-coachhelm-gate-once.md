# P001 — Changelog

## 2026-12-06 — The shell's Ask key shares CoachHelm's switch read with the page

```text
Design package: none (Sentry, 6 Dec 2026: the same coach row read 6 to 8 times in one Home load)
PR/commit:      agent/live-bugs
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `data/shell.ts`: the coach's Ask key asks `coachHelmGateForRequest` (React `cache()`, keyed by coach and acting team) instead of the gate directly, so the layout and the page share one read. Detail in `docs/clubhouse/changes/2026-12-06-coachhelm-gate-once-per-request.md`.

### Verification

- The shell, data, CoachHelm and Home test folders pass; typecheck passes. Not measured on a real load.
