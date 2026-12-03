# Changelog

## 2026-12-01 — Practice home and library: honest reads, archived drills, phone and desk

```text
Design package: Practice audit, 1 Dec 2026 (RULES R8, R15, R17)
PR/commit: agent/practice-home-library
Contract IDs: none
Actions: archiveTeamDrill with archived: false (Restore), unchanged action
Data impact: reads only; no schema change
Held items: none
```

### Changed

- A player's Practice reads only their team's live plans, and reads the coming practices first, so the next
  plan is on the page however many were published since. Called-off practices stay hidden (R15).
- Home says "Showing the 200 most recently edited of N plans" past its cap; drills read whole, a page at a time.
- A past plan opens its page, never the builder, draft or not, and never says it has edits to publish (R17).
- An archived drill is listed apart under Archived with Restore, on Drills, in the desk's pane and on its own page;
  a plan that names one still shows its name in the builder (R8). "Used in" is counted by the database.
- The builder's helper follows CoachHelm's own switch for the coach and team, closed when it does not read.
- Time ranges keep AM and PM on both ends across noon and midnight; durations read "1 h 10" everywhere.
- The day strip counts a rotation as one block, and Up next draws the clock under it.
- Desk: Up next in two columns with every block; Drills as a list with the picked drill beside it; the player's
  next practice beside their plans. Phone: Up next's "N more blocks in the plan" opens the plan.
- A player's week and rows leave off "Published"; their past plans have Show more.
- On a phone a failed Practice page holds the whole canvas.
