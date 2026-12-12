# P006 — Changelog

## 2026-12-12 — Calendar: the phone date picker sheet keeps its normal height

```text
Design package: none (Codex review fix)
PR/commit: agent/clubhouse-bug-fixes (#2841)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `calendar.css`: the phone editor sheet selectors no longer squeeze the date
  picker sheet.

### Why

- Codex flagged that the picker lost its height on phones.

### Verification

- `editor-phone-sheet-css` vitest suite. Not seen on an iPhone.
