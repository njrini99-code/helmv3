# Changelog

## 2026-12-02 — Practice: scheduled publish (RULES F6)

```text
Design package: Practice RULES.md section E, F6 (owner 2026-12-01; kept lean on the owner's word: one option, one line, one cron)
PR/commit: agent/practice-schedule-alerts
Contract IDs: CH-17020 (Bridge 170610), CH-17206 (Bridge 170611)
Actions: schedulePracticePublish, cancelScheduledPublish (new, practice-schedule.ts); publishPracticePlan now runs runPracticePublish
Data impact: golf_practice_plans.publish_at and publish_at_set_by, a trigger that clears them on any publish, three functions (20261201100000, held)
Held items: the migration; until it is applied Publish at is hidden and the cron answers 200 doing nothing
```

### Added

- Publish at… in the publish confirm: Night before or Practice day and a time, in the team's zone, opening on 8:00 PM the night before.
- "Publishes Tue 8:00 PM" with Cancel on the plan bar while a time is set.
- `/api/cron/practice-scheduled-publish`, every minute: publishes the saved draft through the coach's own publish (same checks, same
  notices), recorded as published by the coach who set the time. A plan that can't go is not published; its coach is told why, once.

### Changed

- `publishPracticePlan`'s body moved to `src/lib/golf/practice-publish-core.ts` (`runPracticePublish`), so the cron and the button
  publish the same way. Its behaviour is unchanged.
- Any publish clears a scheduled one (a database trigger), so publishing by hand first cancels it.
