# P001 — Changelog

## 2026-12-03 — The offline banner is said once, by a region that was already there

```text
Design package: none (component behaviour audit, constitution Article XVII)
PR/commit: agent/clubhouse-component-behaviour
Contract IDs: CH-1901 (behaviour only)
Actions: none
Data impact: none
Held items: none
```

### Changed

- `shell/OfflineBanner.tsx`: a hidden status line is on the page from the start
  and gets the offline words when the connection drops. The drawn banner
  (CH-1901) is hidden from VoiceOver, so the words are said once. Before, the
  banner was a status that mounted with its words already in it, which
  VoiceOver often does not read.

### Why

- Shared component behaviour audit (2026-12-03), rows L1-L2: L1 failed on the
  code before this change.

### Verification

- `shell/__tests__/live-regions.test.tsx` (L1, L2); `__tests__/shell.test.tsx`
  CH-1901 tests unchanged and passing.
