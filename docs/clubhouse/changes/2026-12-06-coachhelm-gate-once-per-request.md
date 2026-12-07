# Shared pieces: changelog

## 2026-12-06 — CoachHelm's switch is read once per request

```text
Design package: none (Sentry, 6 Dec 2026: the same coach row read 6 to 8 times in one Home load)
PR/commit:      agent/live-bugs
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     the other repeated coach reads on a Home load (a second profile read by the layout's entry check, and two by-id reads) are not traced to their callers yet
```

### Changed

- `data/coachhelm-gate-request.ts` (new): `coachHelmGateForRequest`, the CoachHelm gate under React `cache()`, keyed by coach and acting team. `data/shell.ts` (the Ask key) and `data/coachhelm-gate.ts` (the board and Ask pages) ask it instead of the gate directly, so the layout's ask and the page's are one read of the coach row, the coach's settings and the team's staff.

### Verification

- `data/__tests__/coachhelm-gate-request.test.ts`, and the data, shell, CoachHelm and Home test folders (2,477 tests), typecheck. Not measured on a real load (code only this week): the saving is two to three reads of the three the gate makes, per Home load.
