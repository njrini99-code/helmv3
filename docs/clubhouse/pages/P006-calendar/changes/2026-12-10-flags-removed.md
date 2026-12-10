# P006 — Changelog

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

- **Tournament sections are always read.** The calendar loader no longer asks
  `golf_tournaments_v1`; it still reads around missing tournament tables. The
  editor's "Set up in Tournaments" path and the inspector no longer check the
  flag. Nothing a coach sees changes.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
