# Shared pieces: changelog

## 2026-12-10 — One reader for a computed `translate`'s y

```text
Design package: none (found by the jsdom 31 test migration)
PR/commit:      agent/jsdom-31 (#2823)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `lib/sheet-drag.ts`: exports `chTranslateY(translate)`. A dropped y (`0px`,
  which is how a browser writes `0 0px`) and `none` read 0; an empty value reads
  NaN. Pull-to-refresh uses it; sheets and the bell stacks already handled the
  dropped y their own way.

### Verification

- `lib/__tests__/translate-y.test.ts`.
