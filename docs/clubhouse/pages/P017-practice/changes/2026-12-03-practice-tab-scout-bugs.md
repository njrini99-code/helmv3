# Changelog

## 2026-12-03 — Practice: bugs from the tab scout

```text
Design package: RULES F5 (scored drills), N-00 4.12 (Run); Practice tab scout 2026-12-03
PR/commit: agent/practice-bugs
Contract IDs: none new
Actions: none changed (recordDrillScore and savePracticePlan are called as before)
Data impact: none (no migration)
Held items: moving a practice's start from Run (needs a calendar-event write that respects "Tell players"; see below)
```

### Fixed

- Scores started at 0, for the first player and for the next one Run picks after a save, so Save recorded a zero nobody
  entered. A score now starts blank and Save waits for a value, in Run and on the player's own plan. A typed 0 still saves.
- Run's player chips showed first names only, so two players called Jake looked the same. Colliding first names get a last
  initial ("Jake M."), and the full name if those collide too (`chipNames` in `lib/names.ts`, built on `firstName` and
  `shortName`).
- The two Shift buttons were labelled "5 min earlier" and "Shift the rest 5 min later". Both now say "Shift the rest 5 min
  earlier" / "later", with the visible words inside the label.
- Before the start, Shift grew or shrank the first block (Warm-up), because the block "under way" before practice is the first
  one. Shift is now offered only while practice is live, and a confirm shifts the block that was under way when its button was
  pressed, not whichever is under way a minute later.
- The player's Practice tab drew Now and Next as they were when the page loaded. They now move with the clock once a minute
  (`useNow` and the plan page's `stopsAt`).

### Not changed

- Moving the start time from Run. The start is the calendar event's `start_time`; the only writer (`updateGolfEvent`) tells
  attendees about every start change, which would break Run's "Tell players is off by default". Held for a decision.
- The hours limit (the flat 20 h in `practice-insights-shape.ts`) is an owner decision, PRAC-3.
