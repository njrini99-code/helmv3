# Changelog

## 2026-12-02 — Own-work completion and make-ups (RULES F3, F4)

```text
Design package: Practice audit 1 Dec 2026, RULES.md section E (F3, F4); owner: keep both lean
PR/commit: agent/practice-completion-makeups
Contract IDs: CH-17009, CH-17010 (new, Bridge 170610)
Actions: setOwnWorkDone, createPracticeMakeup, completePracticeMakeup (new file practice-makeups.ts)
Data impact: new table golf_practice_plan_line_done and function golf_practice_line_done_set (20261201100000, HELD)
Held items: 20261201100000 (apply after review); make-up blocks on the player card need 20261201090000 (PR #2710)
```

### Added

- A player ticks each of their own-work lines done on their plan page.
- A coach sees "Own work 6 of 8 done" beside Seen by, and who isn't done (Not done, or Overdue once the practice day is over in the team's zone).
- A coach sends a make-up from a published plan: a player and a due date. It holds only that player's part of the plan, is published at once, and only that player is told.
- A player sees each make-up on Practice home ("Make-up · due Fri") with its blocks, and marks it done. The coach sees Done, Not done or Overdue.

### Changed

- The publish fan-out takes an optional link: a make-up's notice opens the player's Practice.
- Plan format's "See it in your format" and published count read event plans only, never a make-up.
