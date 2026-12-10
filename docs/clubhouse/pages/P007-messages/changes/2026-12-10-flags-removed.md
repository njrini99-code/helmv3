# P007 — Changelog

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

- **Class awareness is always on for a coach's threads** (`class_awareness_v1`
  was on in production): Notify anyway and the class caption no longer check
  the flag. Nothing anyone sees changes.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
