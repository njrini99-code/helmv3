# Shared lib — Changelog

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

- **`signal.ts` and `track-server.ts`:** the bridge metadata is always
  attached; `clubhouse_signals` (on in production) no longer gates anything.
- **`use-class-day.ts`:** comment only; the hook no longer has a flag to
  follow, only `enabled` for a caller without a team.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
