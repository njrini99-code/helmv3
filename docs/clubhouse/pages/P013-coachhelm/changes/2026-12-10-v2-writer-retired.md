# P013 — Changelog

## 2026-12-10 — CoachHelm: the hidden v2 writer is retired

```text
Design package: feature-flag removal follow-up (coachhelm_v2_writer_stop_v1 was deleted; the writer it gated now stops for good)
PR/commit: agent/flags-out
Contract IDs: none
Actions: none added or removed
Data impact: the after-round run writes no golf_coach_insights rows with metadata.v2_engine and no longer sets them 'dismissed' after 3 days; existing v2 rows stay, unread
Held items: none
```

### Changed

- The coach file's dismissed list (Undo after reload) shows only reads the
  coach could have dismissed: v3 rows (`V3_ENGINE_FILTER`). Old v2 rows the
  age sweep marked 'dismissed' no longer appear there.
- The coach's "new insights after round" push counts only reads that run made
  visible, and is not sent when it made none.
- Recheck's "N new reads" counts the same visible reads.

### Why

- No screen reads v2 rows, so the push counted insights a coach could never
  open, and the sweep's 'dismissed' rows looked like coach dismissals.

### Verification

- `src/test/coachhelm/v2/insights/after-round-v2-writer-retired.test.ts` and
  `src/clubhouse/data/__tests__/coachhelm-file-loader.test.ts`. Not seen in a
  browser.
