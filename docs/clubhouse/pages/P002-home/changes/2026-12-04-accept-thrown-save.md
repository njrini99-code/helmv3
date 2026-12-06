# P002 — Changelog

## 2026-12-04 — Up next Accept goes back to Accept when the save throws

```text
Design package: none (Codex review of #2776)
PR/commit:      fix/codex-accept-copy-week
Contract IDs:   CH-10001 (reused), CTL-P002-078 (unchanged)
Actions:        respondToEvent(eventId, 'accepted') (unchanged)
Data impact:    none
Held items:     none
```

### Fixed

- `screens/home/UpNextAccept.tsx`: a write that threw (a dropped connection)
  left the key on Accepted while the toast said it failed. It now goes back to
  Accept, as a refusal already did; useAction still reports and toasts the
  throw.
- Test: a new event in Up next starts at Accept, not the last one's Accepted
  (player Home keys the card by event id since #2777).
