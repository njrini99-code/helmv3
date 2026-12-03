# Changelog

## 2026-12-02 — taskStatus takes an optional clock

```text
Design package: none (a correctness fix found by CI)
PR/commit: this branch (agent/design-sync, PR #2721)
Contract IDs: none changed
Actions: none
Data impact: none
Held items: none
```

### Changed

- `taskStatus` in `src/clubhouse/data/hub.ts` takes an optional `now` (default: the wall
  clock) and hands it to `isGolfTaskOverdueInZone`. Team Hub still calls it without one, so
  its tasks read exactly as before; Coach Home's queue passes its own clock (P002).

### Why

- Home's "Waiting on you" uses Team Hub's task rule and must count against the clock Home is
  given, or its overdue count drifts from the rest of the queue in tests.

### Verification

- `npm run check:changed`: eslint, tsgo and related vitest (including the Team Hub tests) exit 0.
