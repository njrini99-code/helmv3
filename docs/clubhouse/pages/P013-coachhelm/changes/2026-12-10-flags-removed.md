# P013 — Changelog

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

- **The Ask slash menu always offers lineup.** `golf_tournaments_v1` was on in
  production, so the route passes `{ plans: true, lineup: true }`; CoachHelm's
  three Tournaments tools are always registered.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
