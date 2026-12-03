# Changelog

## 2026-12-03 — Practice: Discard edits never republishes a changed drill (Codex review of PR #2714)

```text
Design package: RULES R12, R13; Codex review of PR #2714
PR/commit: agent/codex-practice-db
Contract IDs: none new (CH-17003 kept)
Actions: discardPracticePlanEdits
Data impact: none (no migration; golf_practice_plan_publish, migration 010600, is unchanged)
Held items: none
```

### Fixed

- Discard edits saved the live body over the draft and then republished it. A republish freezes each drill as the library has
  it now, so a drill edited (or deleted) since the publish reached players through Discard, with nobody told.
- Discard now compares the drill cards the live version froze with the ones a publish would freeze now, before it writes
  anything. When they match it works as before. When they differ the draft is still set back, nothing is republished, any
  scheduled publish is cleared, and the coach reads "Edits discarded. A drill in this plan changed in your library since you
  published, so the plan still shows Edits not published. Players keep the drill as they have it until you publish again."
- When the drills can't be read, nothing is written and Discard says it couldn't discard the edits.
