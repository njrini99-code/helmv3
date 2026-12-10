# P012 — Changelog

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

- **Class awareness (P-10) is always on.** `class_awareness_v1` was on in
  production. Classes always reads and writes `status_enabled` (falling back
  when the column is missing) and always draws the Class status panel; the
  preview still draws without it. Nothing a player sees changes.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
