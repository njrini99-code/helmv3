# P002 — Changelog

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

- **The coach's class line always draws** (it no longer asks
  `class_awareness_v1`, which was on in production). Nothing a coach sees
  changes.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
