# P014 — Changelog

## 2026-12-03 — A team lookup that failed is the failed list, not "no team"

```text
Design package: none (existing states)
PR/commit: claude/ch-placeholders-screen-reads
Contract IDs: 140406 (CH-14306), 140608 (CH-14201)
Actions: getRecruits, createRecruit, updateRecruit, deleteRecruit (recruiting.ts, resolveCoachAndTeam)
Data impact: none
Held items: none
```

### Changed

- `resolveCoachAndTeam` resolves the team three ways (`resolveCoachActiveTeamForRequest`): `failed` answers "Could not
  check your team. Try again." with no `errorCode`, so the page draws the list that didn't load with Try again
  (CH-14201); only `none` is `no_team`, the "You aren’t on a team yet" page (CH-14306).
- A failed coach read is logged (`recruiting.resolveCoachAndTeam`) and answered the same way, no longer as "Coach profile
  required".

### Why

- Placeholders audit 2026-12-03 #9: a lookup that failed told a coach with a team to join one.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests (`recruiting.test.tsx` › CH-14201 CH-14306,
  `recruiting-team-lookup.test.ts`).
