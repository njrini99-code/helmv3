# P005 — Changelog

## 2026-12-10 — Focus loop: the verdicts flag is gone

```text
Design package: Nick, 10 Dec 2026, flag removal: "whatever's the most up to date needs to be in production"
PR/commit:      agent/flags-w3-engine
Contract IDs:   none
Actions:        none
Data impact:    none (coachhelm_verdicts_v1 was already on in production)
Held items:     none
```

### Changed

- `data/focus-loop.ts` no longer checks `coachhelm_verdicts_v1`: the focus
  loop always reads the verdicts. `FocusLoop.tsx` and `stats.css`: comments
  only.

### Why

- The flag was on in production; its ON behaviour is now the only behaviour.

### Verification

- `focus-loop` data and screen tests, eslint, `npm run check:changed` and
  `npm run clubhouse:check`. No screen looks different in production, so no
  browser pass was made.
