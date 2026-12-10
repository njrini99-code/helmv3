# P013 — Changelog

## 2026-12-10 — CoachHelm engine folder renamed: v2 → core

```text
Design package: none (code move, no behavior change)
PR/commit: agent/coachhelm-core
Contract IDs: none
Actions: none added or removed
Data impact: none
Held items: none
```

### Changed

- `src/lib/coachhelm/v2/` is now `src/lib/coachhelm/core/`. This page's data
  loaders import the insight types and the visibility gate from the new path.
  Nothing a coach or player sees changes.

### Why

- The folder is the live foundation CoachHelm runs on, not an old engine; the
  name said otherwise.

### Verification

- `npm run typecheck`, `npm run lint` and the unit suite.
