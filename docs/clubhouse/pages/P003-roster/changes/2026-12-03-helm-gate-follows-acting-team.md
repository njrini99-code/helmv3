# P003 — Changelog

## 2026-12-03 — The roster's CoachHelm column follows the acting team's switch

```text
Design package: none
PR/commit:      agent/coachhelm-fixes (#2723)
Contract IDs:   none new
Actions:        none new
Data impact:    none
Held items:     none
```

### Changed

- The roster loader asks the CoachHelm gate about the team on the screen, not
  only about the coach. A coach on two teams sees the CoachHelm column on the
  team where CoachHelm is on, and "off" on the team where it is not. Nothing
  about the layout changes.

### Why

- The gate has a per-team switch. The loader passed the coach alone, so the
  coach's other team decided for this one (peer review of #2723, finding 5).

### Verification

- `src/clubhouse/__tests__/coachhelm.test.tsx` checks the gate is asked with the
  acting team.
