# P006 — Changelog

## 2026-12-04 — Copy a week keeps its week after a partial failure

```text
Design package: none (Codex review of #2777)
PR/commit:      fix/codex-accept-copy-week
Contract IDs:   CH-6025 (unchanged), CTL-P006-176, CTL-P006-177 (unchanged)
Actions:        copyGolfEventsToNextWeek (unchanged)
Data impact:    none
Held items:     none
```

### Fixed

- `screens/calendar/copy-week.tsx`: when part of a copy failed, the page moved
  to next week behind the open sheet, so the sheet's rows became next week's
  and Publish could copy those a week further. The sheet now keeps its source
  week, and the page goes to the new week when the sheet closes. A whole copy
  still goes there at once and closes; a toast's Try again after closing still
  moves the page.
