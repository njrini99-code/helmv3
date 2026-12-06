# Clubhouse (cross-page) — Changelog

## 2026-12-06 — Modal: the medium detent has no user now

```text
Design package: none (owner, 6 Dec 2026: the Calendar event editor takes the whole page on a phone)
PR/commit:      agent/event-editor-phone
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ui/Modal.tsx`: a comment only. `mediumDetent` (CB-2, 3 Dec 2026) stays, with `useSheetMedium` and its tests, but no
  sheet turns it on: Calendar's event editor, its one user, now opens full height (P006's entry of the same date).
  Removing the prop and the hook is a separate cleanup.
