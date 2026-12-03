# P005 — Changelog

## 2026-12-03 — A player's stats is pushed and popped

```text
Design package: none (owner pick MO-7 B, 2026-12-03)
PR/commit:      agent/motion-nav
Contract IDs:   none new (contract section 16 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `?player=` on Stats is a page of its own for page motion (`chNavPath`): opening it from Team stats, Home or Roster
  pushes on the live page, and "‹ Team" or the browser's Back pops it. No carried figure travels (option B).

### Verification

- `lib/__tests__/nav-motion-stats-player.test.ts`. Not checked on a device.
