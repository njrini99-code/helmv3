# Changelog

## 2026-12-01 — Plan page, Run and Print (premium); frozen drills, roster and shortened-practice rules

```text
Design package: Practice audit 1 Dec 2026 and RULES.md (R12, R15, R18)
PR/commit: agent/practice-plan-run-print
Contract IDs: none new (CONTRACT.md 10 and 15 gain R12, R15, R18; controls CTL-P017-140 to 144)
Actions: savePracticePlan (Trim, Add), updateGolfEvent (Extend); no new server action
Data impact: none (no migration; reads the drills golf_practice_plan_publish already freezes into the version body)
Held items: none
```

### Changed

- R12, frozen at publish. Players, Print and Run read each drill from the live version's own snapshot (`body.drills`, written by
  `golf_practice_plan_publish`). A version published before the snapshot falls back to the drills as they are now. The coach's plan
  page and the builder say "Drill updated since publish" when the bank's card changed or was archived since; players keep the
  published card until the coach republishes.
- R15, practice shortened. When the practice now ends before the published plan does, and earlier than it did at publish, the coach's
  page says "This plan now runs N past the practice", with Trim the last blocks (into the draft, never under 5 minutes, never removing
  a block) and Extend to X (the calendar's own update). Nothing republishes by itself.
- R18, roster changes. "2 players aren't in this plan" with Add, for active players not in the plan, and for plan players in no group
  while the plan has Stations. Add fills the smallest group first (the earlier group on a tie, newcomers by last name) into the draft.
- The coach's plan page: the state line (Draft, Published, Edits not published) with one primary action ("Review and publish" or
  "Publish edits", which opens the builder's Review step), who published it, Run on the day, the banners, then the groups and stops.
  Discard edits reads red. On a desk from 1100px the sheet and the coach's pane sit side by side.
- Run: "Starts in N" up to 2 hours before, the block at arm's length with the minutes left and a bar of the block, what comes next,
  and "Practice is over" up to 2 hours after. The clock is the team's zone; the phase is epochs, so a practice across midnight is one.
- Print says which plan it prints: "The published plan: what players have", "Draft: not what players have", or, with edits, a switch
  to "Your edits" marked Draft.
- The sheet's length reads "3 h 10", not "3.2 h".
