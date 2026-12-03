# P001 — Changelog

## 2026-12-03 — What's new: a team lookup that failed is a failed read, not "no team"

```text
Design package: none (existing states)
PR/commit: claude/ch-placeholders-screen-reads
Contract IDs: CH-13231, CH-13385
Actions: getWhatsNewForCoach (whats-new.ts)
Data impact: none
Held items: none
```

### Changed

- `getWhatsNewForCoach` resolves the coach's team three ways (`resolveCoachActiveTeamForRequest`). A lookup that failed
  is logged (`getWhatsNewForCoach.team`) and fails the action, which the page draws as "What’s new didn’t load" with Try
  again (CH-13231). Only a coach with no organization, or whose lookup answered none, gets the no-team state (CH-13385).

### Why

- Placeholders audit 2026-12-03 #18: a lookup that failed told a coach on a team that they aren't on one.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests (`whats-new-team-lookup.test.ts`).
