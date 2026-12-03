# Changelog

## 2026-12-02 — Waiting on you: overdue tasks are counted against Home's clock

```text
Design package: none (a correctness fix found by CI)
PR/commit: this branch (agent/design-sync, PR #2721)
Contract IDs: none changed
Actions: none
Data impact: none (same reads; only the "today" the overdue rule compares against)
Held items: none
```

### Changed

- Coach Home's "Waiting on you" counts a task as overdue against the `now` Home passes to
  `loadCoachQueue`, the same clock its replies already use, instead of the wall clock.
  In the app the two are the same moment, so nothing a coach sees changes.

### Why

- `src/clubhouse/__tests__/home-data-completeness.test.ts` pins `now` to 2026-10-01 with a
  task due 2026-12-01. From 2026-12-02 the wall-clock rule counted that task as overdue and
  the test failed on every branch.

### Verification

- `npm run test:file -- src/clubhouse/__tests__/home-data-completeness.test.ts`: 28/28.
- `npm run check:changed`: eslint, tsgo and related vitest all exit 0.
