# P008 — Changelog

## 2026-12-03 — The team CoachHelm switch says it didn't load instead of disappearing

```text
Design package: none (an existing notice in a new place)
PR/commit: claude/ch-placeholders-screen-reads
Contract IDs: 80804; CH-8217 (new)
Actions: getTeamCoachHelmAccess, getOrCreateTeamCoachHelmSettings, updateTeamCoachHelmSettings (insights-coachhelm.ts)
Data impact: none (reads only; no migration)
Held items: none
```

### Changed

- The access check behind Settings › CoachHelm "CoachHelm for the whole team" (`ensureCoachOnTeam`, was
  `ensureCoachInTeamOrg`) asks what RLS gates on: the caller's own coach row, then their staff row on the team, then
  `is_golf_team_primary_coach`. It no longer matches the coach row's organization to the team's, which refused
  (Forbidden) a coach staffed on the team whose coach row names another organization or none.
- Every read in the check is read for its error: a failed user, coach, staff or head-coach read is logged
  (`insights.teamCoachHelmAccess`) and returns "Could not check your access to this team", never "Forbidden" and never
  "an assistant". A missing session is still "Not authenticated".
- `loadCoachHelm` sets `teamFailed` when there is a team and its check or row read failed. The switch's place then shows
  "Team settings didn’t load" + "Nothing was changed. Reload to try again." with Try again (CH-8217, `ReadFailed bare`),
  in the CoachHelm card on desktop and the "On and off" group on the phone. A coach with no team has no team row and no
  notice.
- `useCoachHelmPower` keeps the team switch in step with each new read: when Try again (or a refresh) reads the team row
  after a failed read, the switch comes back with that row; when a later read fails, the switch steps aside for the
  notice instead of showing the last row as if it were current. A switch the coach already holds is not reset by a
  refresh that reads the same row.

### Why

- Placeholders audit 2026-12-03 #5: the row disappeared for staffed coaches and a head coach could read as an assistant
  when the check failed.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests (`settings-server.test.tsx`,
  `settings.test.tsx` › CH-8217, `coachhelm-team-access.test.ts`).
