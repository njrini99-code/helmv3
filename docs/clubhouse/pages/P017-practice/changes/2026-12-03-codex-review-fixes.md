# Changelog

## 2026-12-03 — Practice: unsaved edits survive a reload, and four plan-read fixes (Codex review)

```text
Design package: Codex review findings on PRs #2709, #2711, #2713, #2714, #2715, #2716, #2718
PR/commit: agent/codex-practice-client
Contract IDs: none new
Actions: none
Data impact: none (reads only; no migration)
Held items: none
```

### Fixed

- Builder autosave no longer forgets the kept draft on its mount pass, so edits kept in the browser come back after a
  reload (also under StrictMode, and on a plan the loader repaired). An undone edit still clears the kept copy.
- The live sheet shows the live version's own title; a title edited since publish shows on the draft sheet only.
- Each stop of a group's path names its own station's frozen drill (looked up by station id), not the first station
  with the same place and note.
- Every open make-up card loads its blocks, not only the first three (up to the RPC's 20).
- A failed measured-rounds read marks strokes gained as not loaded on Practice insights; the practice minutes stay.
