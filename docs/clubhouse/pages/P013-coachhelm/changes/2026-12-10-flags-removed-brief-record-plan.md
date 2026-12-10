# P013 — Changelog

## 2026-12-10 — CoachHelm: the Monday brief, Track record and course plan lose their flags

```text
Design package: none (flag removal; production already ran these on)
PR/commit: agent/flags-w4-rest
Contract IDs: CH-13932, CH-13960, CH-13916, CH-13986
Actions: getCoursePlan, listCoursePlanCourses, getMyCoursePlan, listMyCoursePlanCourses (no longer answer not_available)
Data impact: none
Held items: none
```

### Changed

- `coachhelm_monday_brief_v1`, `coachhelm_track_record_v1` and
  `coachhelm_course_plan_v1` are gone from the code. Their on behaviour is the
  only behaviour: `?view=monday-brief` and `?view=track-record` always open
  their views for a coach (`routes/coachhelm.tsx`), the team board always
  starts the brief and Track record reads (`data/coachhelm-team.ts`), the Brief
  always reads the Track record (`data/coachhelm-coach-brief.ts`), and the
  boards always offer the course plan (`data/coachhelm.ts`).
- The wrapper modules `lib/coachhelm/v3/monday-brief/flag.ts`,
  `lib/coachhelm/v3/track-record/flag.ts` and
  `lib/coachhelm/course-plan/flag.ts` are deleted. Comments naming the flags
  are updated.

### Why

- Production ran with these flags on while local development ran with them
  off, so audits on `next dev` did not match production (owner, 2026-12-10:
  the most up-to-date version is what production runs).

### Verification

- Targeted vitest on the changed suites, eslint on changed files,
  `npm run check:changed` and `npm run clubhouse:check`. No browser check:
  production already draws these views.
