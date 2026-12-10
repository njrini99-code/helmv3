# P013 — Changelog

## 2026-12-10 — CoachHelm: the engine flags are gone, their behaviour is always on

```text
Design package: Nick, 10 Dec 2026, flag removal: "whatever's the most up to date needs to be in production"
PR/commit:      agent/flags-w3-engine
Contract IDs:   CH-13942, CH-13943, CH-13970, CH-13990, CH-13991, CH-13992, CH-13993
Actions:        none
Data impact:    none (every flag removed here was already on in production)
Held items:     none
```

### Changed

- The board, the Read, the Deep dive and the coach's File no longer check
  `coachhelm_support_v1`, `coachhelm_verdicts_v1`, `coachhelm_corrections_v1`,
  `coachhelm_recheck_v1`, `coachhelm_root_cause_diagnosis`,
  `coachhelm_team_pool_v1` or `coachhelm_team_pattern_v1`. The engine inputs
  carry no `flags` field (`ChEngineFlags` is gone); the support, cause,
  lifecycle, verdict, audit and correction lines are drawn whenever the row
  carries the field.
- `team/SpotCard.tsx`: the Team patterns card has no "off" state; it is
  `ok` or `failed`.
- `Corrections.tsx`, `read/parts.tsx`, `writes.ts`, `coachhelm.css`: comments
  only.
- The catalog rows above no longer say "drawn only with the flag on".

### Why

- The owner's rule: every flag in this set was on in production, so its ON
  behaviour is now the only behaviour and the OFF path is deleted.

### Verification

- Targeted vitest suites for every changed file, eslint on the changed files,
  `npm run check:changed` and `npm run clubhouse:check`. No screen looks
  different in production, so no browser pass was made.
