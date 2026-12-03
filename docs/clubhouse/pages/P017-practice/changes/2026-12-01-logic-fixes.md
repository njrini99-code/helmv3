# Changelog

## 2026-12-01 — Practice logic fixes from the 1 Dec audit and RULES.md

```text
Design package: Practice audit 1 Dec 2026 (REPORT.md) and RULES.md
PR/commit: agent/practice-logic-fixes
Contract IDs: CH-17103, CH-17104, CH-17105, CH-17106, CH-17008, CH-17505
Actions: savePracticePlan, savePracticePlanDraft, deletePracticePlan, publishPracticePlan, discardPracticePlanEdits (new), practice library actions
Data impact: none (no migration; reads golf_practice_plan_versions.published_by and golf_practice_plans.updated_by)
Held items: plans published before this change keep CoachHelm's reasoning in their live version until they are republished
```

### Changed

- CoachHelm's reasoning for a block goes to the coach-only Why, not the Note players read. The Note field says "Players see this."
- Publish reads the team's zone from `golf_team_settings`.
- Publish waits for a clean save and refuses while a save failed, is offline or stale; a double tap starts one hold.
- The confirm counts players only: "Publish to 9 players".
- Players who left the team are dropped on the builder's load and on every save.
- The plan, builder and print pages check the plan is the signed-in coach's active team's; a player is sent by the dashboard role.
- Delete refuses a published plan and fails when nothing was deleted. Library changes fail when no row changed. A copied library
  drill takes its area and kind from the library's category and a length in 1 to 180.
- Run shows the whole team's timeline when nobody is grouped, and holds Shift while there are unpublished edits.
- An edit undone before its save ran goes back to Saved. Edits are kept in the tab and saved at once on leaving.
- R7: a Stations plan with an ungrouped player, an empty group or a group out of the rotation can't be published.
- R10: each late block is named, and Review offers "Extend the practice to X".
- R13: Discard edits; Print reads the live version.
- R14: a stale save names who saved and offers "Re-apply my changes".
- R19: "Published by Coach X".
