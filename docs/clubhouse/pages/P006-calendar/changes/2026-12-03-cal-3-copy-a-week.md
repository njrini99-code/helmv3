# P006 — Changelog

## 2026-12-03 — Calendar: copy a week, with its clashes shown, in one sheet (CAL-3 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-3 option A, owner pick
PR/commit:      agent/calendar-copy-week (stacked on agent/calendar-picks)
Contract IDs:   60185 (new), 60691 / CH-6025 (new), 60809 (new); sections 08 and 20 prose
Actions:        copyGolfEventsToNextWeek (new, calendar-events.ts); createGolfEvent gains an internal notify option
Data impact:    writes golf_events and golf_event_attendance rows through createGolfEvent's path; no schema change
Held items:     needs security review before landing
```

### Changed

- `src/lib/calendar/copy-week.ts` (new, server only): `copySkipReason` (plain practice, meeting, other of the week named;
  not cancelled, not a series' day), `shiftZoned` (7 days on the team's wall clock, the target day's own offset),
  `copyKey` (a v5-layout UUID from team, source and day), `COPY_WEEK_MAX` (60).
- `src/app/golf/actions/calendar-events.ts`: `copyGolfEventsToNextWeek({ fromWeek, sourceIds, notify })`, behind
  `withAdminObserved`. Signed-in coach and team as `createGolfEvent`; sources read with `.eq('team_id', teamId)`;
  invitees from attendance rows with `notified_at` on the active roster (a failed read stops the copy rather than making
  every copy open to the team); each copy through `createGolfEventImpl` with `requestId: copyKey(...)`, so a retry lands
  on the copy already made; results per event; a failure is logged with `logServerError` and named in the answer.
  `createGolfEventImpl` takes `{ notify }` (default unchanged): `false` skips only the `after()` fan-out, so nothing is
  sent; attendance rows are still written, without notices.
- `screens/calendar/copy-week-model.ts` (new): `copyRows`, `copyClashes` (findOverlaps against the target week),
  `copyWeeksLine`. `screens/calendar/copy-week.tsx` (new): `CopyWeekSheet`. `Calendar.tsx`: More › Copy a week (coach,
  desk and phone), then the new week and a fresh read. `styles/calendar.css`: `.ch-copy*`.
- Catalog CH-6025 (`docs/clubhouse/catalog/calendar.md`); Bridge IDs 60185, 60691, 60809.

### Why

- Most of a college season is the same week again; Duplicate was about five steps an event.

### Open

- Large weeks publish one by one on the server (up to 60 per call); a slow call shows the shared slow-save notices.
- "your busy time" clashes are drawn from the coach's own busy time only, as the editor's are.

### Verification

- `src/lib/calendar/__tests__/copy-week.test.ts` (DST across 1 Nov 2026 and into March; skip rules; key stability).
- `src/app/golf/actions/__tests__/copy-week.test.ts` (copies a week on with times kept across DST; invitees without the
  departed player; nothing told by default; a repeat adds nothing; notify only for events that ask for replies; a player
  refused; another team's event not found; a part that fails names it and keeps the rest; empty and oversized refused).
- `src/clubhouse/__tests__/calendar-copy-week.test.tsx` (rows and defaults, the clash line, the one call, the toasts).
- Screenshots: none taken (code-only session). `npm run build` and typecheck not run locally (CI runs them).
