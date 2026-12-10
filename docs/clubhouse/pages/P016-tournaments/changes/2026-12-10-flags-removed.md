# P016 — Changelog

## 2026-12-10 — Release flags removed

```text
Design package: none (owner, 10 Dec 2026: remove the feature flags that are on in production)
PR/commit:      agent/flags-w1-clubhouse
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- **Tournaments is always on.** `golf_tournaments_v1` was on in production;
  its checks are gone from the nine routes (now the Clubhouse gate,
  `isClubhouseFor`), the server actions (no more `flag_off` refusal) and the
  CoachHelm reads and lineup tools. Nothing a coach sees changes.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
