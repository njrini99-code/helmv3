# P001 — Changelog

## 2026-12-10 — A pull caught on its way home no longer snaps shut

```text
Design package: none (found by the jsdom 31 test migration)
PR/commit:      agent/jsdom-31 (#2823)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `shell/PullToRefresh.tsx`: the caught position is read with `chTranslateY` (in
  `lib/sheet-drag.ts`). A browser writes `translate: 0 0px` back as `0px`, so
  the old `split(' ')[1]` read NaN on the first frame home from a full pull, and
  a finger landing then snapped the band shut instead of holding it.

### Why

- A real bug: jsdom 31 started writing the value the way browsers do, and the
  test caught it.

### Verification

- `lib/__tests__/translate-y.test.ts` (a dropped y reads 0; `none` reads 0; two
  values read the second) and the existing pull-to-refresh tests.
- Screenshots: none (a one-frame timing case; unit tests cover it).
