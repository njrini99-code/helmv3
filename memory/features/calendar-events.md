# Feature: Calendar And Events

<!-- schema-drift-banner: hand-written above/below; do not auto-band this file -->

## Status

- active

> **⚠️ Schema claims in this file were corrected 2026-08-19 against production.**
> It previously named 17 tables, **10 of which do not exist** — and, because it
> listed them beside the 8 real ones in the same format, described several
> subsystems the product does not have. The 10 are recorded in
> `config/baselines/.doc-schema-baseline.json`; `npm run docs:schema-drift` fails on any new one.
>
> **The 8 calendar tables that exist in production** (verified by direct
> `pg_class` query, and matching what the shipped calendar code queries):
> `golf_events`, `golf_event_attendance`, `golf_event_documents`,
> `golf_academic_exclusions`, `golf_attendance_summary`, `golf_calendar_feeds`,
> `golf_calendar_notifications`, `golf_coach_blocked_time`.
>
> **These 10 table names do not exist:** `golf_recurring_events`,
> `golf_availability_polls`, `golf_poll_responses`, `golf_calendar_sync_log`,
> `golf_calendar_sync_state`, `golf_external_calendars`,
> `golf_event_exclusions`, `golf_event_status_log`,
> `golf_player_availability_blocks`, `golf_player_attendance_stats`.
> Declared absent below so `npm run docs:schema-drift` exempts them
> structurally instead of carrying them in the numeric baseline.
>
> **A missing table does not always mean a missing feature** — check which case
> you're in before concluding anything. See "Current State".

<!-- schema-drift-absent: golf_recurring_events, golf_availability_polls, golf_poll_responses, golf_calendar_sync_log, golf_calendar_sync_state, golf_external_calendars, golf_event_exclusions, golf_event_status_log, golf_player_availability_blocks, golf_player_attendance_stats -->

## Fan-out read failures (2026-10-25)

The shared calendar fan-out binds attendance, membership and email-recipient
read errors. Failed reads reach the existing channel or fan-out error logger;
they do not silently become an empty recipient list. Tournament invitation and
cancellation notice lookups also log failures independently of the saved event.

## Update notices (2026-10-31 audit)

`updateGolfEvent` tells replied players only when the title, place, type, start
or end really differ from the row before the write (the editor sends title and
start on every save, so "was sent" is not "changed"). The Bell type is
`event_updated:<start>|<end>|<hash of title, place, type, all-day>`, so a
place-only or title-only edit at the same time is its own notice; an identical
repeat still dedupes. A series notice names and links the first touched
occurrence that has not happened yet. Class rows no longer end the first-run
empty state, and an all-day row written as the team's own day edges is read with
`eventDaySpan` in the Clubhouse loader.

## Copy a week (CAL-3, 2026-12-03, needs security review)

- `copyGolfEventsToNextWeek({ fromWeek, sourceIds, notify })` in `calendar-events.ts` (observed as
  `copyGolfEventsToNextWeek`) publishes next week's copies of chosen events, each through `createGolfEventImpl`, so the
  coach-only rule, team scoping, validation and invitations are a single publish's. The server re-decides what may be
  copied (`src/lib/calendar/copy-week.ts`: practice, meeting, other of that week, not cancelled, not a series' day),
  reads the sources only on the coach's team, and invites the coach's own invitees (`notified_at`) still on the active
  roster.
- Each copy moves 7 days on the team's wall clock (`shiftZoned`: the target day's own offset, so a DST week keeps its
  times; a reply deadline moves with it) and is published under `copyKey(team, source, day)`, a fixed id, so a retry or a
  second press lands on the copy already made (createGolfEvent's request-id readback).
- `createGolfEventImpl(data, { notify })`: `notify: false` skips the post-response fan-out only; every other caller keeps
  the default. Copies tell no one unless the coach turns on "Tell invited players", and then only events with replies on.
- The answer lists each source as published, skipped (with why) or failed; any failure makes it `success: false` with
  the failed titles named, and each failure is logged (`golf.copyGolfEventsToNextWeek.item`).
- UI: Clubhouse More › Copy a week (`src/clubhouse/screens/calendar/copy-week.tsx`, P006 60185, 60691 / CH-6025, 60809).

## Calendar audit fixes (2026-12-03)

From `~/helm-audit-runs/2026-12-03-calendar-audit/REPORT.md`:

- **Player attendance writes (F1, held).** Migration
  `20261203120000_golf_event_attendance_player_guard` adds a trigger so a
  player may write only `status` and `rsvp_at` on their own row (`notes` stays
  coach-only, its one writer is coach-gated), and not after the event started,
  was cancelled or passed `rsvp_deadline`. It is HELD (`supabase/migrations/HELD.md`).
- **Recipients are the active roster (F6).** Every event-message sender
  (`notifyEventUpdate`, `notifyEventSeriesUpdate`, `fanOutEventCancelled`,
  series fan-outs in `recurring-events.ts`) and the reminder cron drop
  attendance rows of players no longer active on the event's team
  (`src/lib/calendar/active-roster.ts`). In the senders a failed roster read
  keeps everyone, as before; the reminder cron stops the run on it, as on its
  other reads, and the next tick tries again.
- **One invitation writer (F19).** `writeEventInvitationNotices` is the only
  writer of `event_invitation` Bell rows; `sendEventInvitations({ skipNotices })`
  and `EventInvitationFanOut.bellWritten` stop the second write.
- **Series edits (F5, F11).** A series date edit writes the edited occurrence
  last and, if any write fails, puts the rows already written back, so the
  coach's retry computes the same move. If a row can't be put back the coach is
  told to reload instead of retrying blindly. A series edit notifies only for a
  title or place change (dates always), the single-event rule; notes or the
  reply setting alone tell no one.
- **iCal feed (F7, F17, F18).** All-day DTEND comes from `eventDaySpan` (the
  team's own day edges); STATUS is CONFIRMED unless cancelled; the qualifier
  feed filters `event_type = 'qualifier'`.
- **Clubhouse (F4, F9, F13, F15, F22-F25, F27).** A start change keeps the
  event's length only to 11:59 PM; the coach's own blocked time counts in the
  editor's check, `findOverlaps` (`who: COACH_WHO`) and open times; a class
  block whose class no one here owns is not drawn; the roster, blocked time and
  Practice hours' marks are paged, not capped; the phone List lists a range of
  past events; one occurrence of a series edited alone reads "Repeats (editing
  this event)"; `?new=1` opens on the viewed day; `?event=<id>` that the viewer
  can't open toasts "This event isn't available" (`ChCalendarData.eventUnavailable`);
  the `[demo-seed]` marker never shows in notes.

## Current State

Calendar and Events provide team scheduling, RSVP, attendance tracking,
**recurring events**, iCal feed subscriptions, calendar notifications, coach
blocked time, academic conflict detection, class-schedule sync, event document
links, and attendance summaries.

Calendar-day state and schedule-conflict timestamps are rendered in the team's
declared IANA timezone. Feed creation is stable UTC metadata, so its displayed
creation date cannot change between server and client runtimes.

**Recurring events ARE implemented — just not where this file said.** There is no
`golf_recurring_events` table. Recurrence lives on `golf_events` itself:
`recurring` (bool), `recurrence_rule` (text), `parent_event_id` (uuid), driven by
`src/app/golf/actions/recurring-events.ts` (~2,000 lines). Verified 2026-08-19
against `information_schema.columns`.

**"Sync" here means class-schedule sync, not external-calendar sync.**
`src/app/golf/actions/calendar-sync.ts` materializes a player's class schedule
into events (`parseSemesterDates`, `CLASS_EVENT_TYPE`). It has nothing to do with
Google/Outlook, and there is no sync-state or sync-log table.

A schedule goes on, or comes off, the calendar in **one** call: `syncClassesToCalendar` and `removeClassesFromCalendar`
(the single-class actions stay). A page's server actions run one at a time, and an action that calls `revalidatePath`
also re-renders the page it was called from (Next 16: `pathWasRevalidated` is not skipped), so a call per class cost
the checks, the team's zone and a Classes page render once per class. The batch checks the caller and reads the zone
once, runs up to six classes side by side, answers per class in order, and revalidates `/golf/dashboard/calendar` once
(the Clubhouse holds a full prefetch of its tabs for 300 s, so the revalidation is what keeps the Calendar fresh).

**Genuinely not implemented** — no backing table *and* no source references:
availability polling / poll responses, external-calendar connections, player
availability blocks. If asked to extend one of these, it is new work, not an
extension.

The route is shared by coaches and players, but permissions and actions differ. Coaches create/manage events and attendance; players respond and consume schedule context.

## Primary Entry Points

### Routes

- `src/app/golf/(dashboard)/dashboard/calendar/page.tsx`

### Components

- src/components/fairway/pages/calendar/FairwayCalendar.tsx (was removed with Fairway, 2026-11-14)
- `src/components/golf/calendar/PremiumCalendarClient.tsx`
- `src/components/golf/calendar/MonthView.tsx`
- `src/components/golf/calendar/WeekView.tsx`
- `src/components/golf/calendar/DayView.tsx`
- `src/components/golf/calendar/MobileEventSheet.tsx`
- `src/components/golf/calendar/MobileRSVPButtons.tsx`
- `src/components/golf/calendar/editorial/**`

### Actions And Services

- `src/app/golf/actions/attendance.ts`
- `src/app/golf/actions/calendar-feeds.ts`
- `src/app/golf/actions/calendar-sync.ts`
- `src/app/golf/actions/event-documents.ts`
- `src/app/golf/actions/calendar-events.ts` — event lifecycle CRUD (createGolfEvent / updateGolfEvent / deleteGolfEvent), RSVP, conflicts and availability; the separate `event-lifecycle.ts` no longer exists. Coach busy time lives in `calendar-blocked-time.ts` and the notification feed in `calendar-notifications.ts` (all three were split out of the former `golf.ts`, see `src/app/golf/actions/ACTIONS.md`)
- `src/app/golf/actions/recurring-events.ts`
- `src/lib/calendar/**`
- `src/app/api/calendar/events/[id]/ics/route.ts` — one event as a calendar
  file for Clubhouse's Add to Calendar (NA-6, owner pick 2026-12-03). Session
  client, so `golf_events` RLS decides first; then the viewer must coach the
  event's team (`is_team_coach`) or be on its active roster. Class meetings are
  never exported; a player gets a meeting only when invited. Every refusal is
  one 404; signed out is 401. The file holds title, time, all-day and location
  only, `Cache-Control: private, no-store`. Tests beside it.

## Core Data

Verified against production 2026-08-19. **Only the first group exists.**

Real:

- `golf_events` — also carries recurrence: `recurring`, `recurrence_rule`, `parent_event_id`
- `golf_event_attendance`
- `golf_event_documents`
- `golf_academic_exclusions`
- `golf_coach_blocked_time`
- `golf_attendance_summary`
- `golf_calendar_feeds`
- `golf_calendar_notifications`

❌ **Do not exist. Not tables, views, functions, or types** — every one returned
absent from `pg_class`/`pg_proc`/`pg_type`:

- ❌ `golf_recurring_events` — recurrence is columns on `golf_events` (see above)
- ❌ `golf_event_exclusions`
- ❌ `golf_event_status_log`
- ❌ `golf_availability_polls`
- ❌ `golf_poll_responses`
- ❌ `golf_player_availability_blocks`
- ❌ `golf_player_attendance_stats`
- ❌ `golf_calendar_sync_log`
- ❌ `golf_calendar_sync_state`
- ❌ `golf_external_calendars`

## Data Flow

```txt
Coach creates event
  -> createGolfEvent()
  -> WRITE golf_events
  -> optional invitations, documents, qualifier, or travel link

Player responds
  -> respondToEvent()
  -> WRITE golf_event_attendance
  -> pending | accepted | declined | tentative

Coach checks attendance
  -> attendance action/component
  -> update checked_in and absence metadata

Coach compares schedules
  -> getScheduleWindow() (RLS-backed read only)
  -> getUserBusyPeriodsWithStatus() for the coach and selected active roster members
  -> verified free/busy snapshot; partial reads are never presented as free

Calendar renders views
  -> month, week, day, mobile list/sheet
  -> conflict detection against classes and blocked time
```

## Scheduling Workspace

`src/app/golf/actions/scheduling.ts` is the single server boundary for the
Fairway “Find a time” workspace. It requires a coach or player membership in
the requested team; only a coach may request another player’s schedule. The
returned snapshot carries only the team-local day, named busy intervals, and a
per-person verification state. `CalendarSchedulingDialog` rechecks the exact
choice immediately before returning it to the event editor, so a stale visual
snapshot cannot be used as a confirmation.

The workspace is read-only. Creating or editing an event remains in the
existing event actions and reuses `checkScheduleConflicts`.

Acceptance rule (2026-09-09): `acceptProposal(evaluation)` in
`src/lib/calendar/scheduling/evaluate.ts` is the ONE rule for whether a
proposed time may be chosen — every schedule verified and every REQUIRED
person free; optional participants may be busy. `SchedulingWorkspace` uses it
for the task board and the confirm action, and `CalendarSchedulingDialog`
uses it for the final recheck, so an enabled action is never rejected by the
same unchanged selection. `allAvailable` (nobody has an overlap) remains the
stricter signal for wording and for `suggestScheduleTimes`.

Workspace composition: the contextual action lives in `SchedulingTaskBoard`
(Fairway `Elevated`, one floating object) whose content follows the task —
accepted / required person busy (names + "Next open time") / unverified
(names + Retry) / fetch or recheck failure ("Could not verify schedules",
Retry, confirm disabled). The frame reserves the board's space below the
scrolling body. `CalendarSchedulingDialog` opens `ModalShell` with
`presentation="workspace"` (phone: edge-to-edge full height, keyboard-aware;
`sm`+: a wide stage) instead of per-dialog `!important` geometry.

Gesture contract: releasing a drag commits the RELEASE position (a pending
animation frame is cancelled and its coordinate flushed, never dropped); a
lane tap places the window only when the pointer stayed within 8px between
down and up, so horizontal pans and page scrolls never move the selection.
Dragging proposes; nothing is saved until the confirm action. A valid
`golf_coach_blocked_time.recurrence_rule` is authoritative; writes keep its
legacy `is_recurring` flag in sync for older consumers.

## Business Rules

- Coach event writes must be scoped to teams they can manage.
- Player RSVP writes must be scoped to their own attendance row.
- Recurring event edits must respect scope: this, thisAndFuture, or all.
- Feed tokens must be treated as secrets and rate limited.
- Calendar conflict detection should consider classes, blocked time, and exclusions.
- **No player notifications unless the event asks for replies** (owner,
  2026-10-08). RSVPs are off unless the coach turns `golf_events.requires_rsvp`
  on. With it off, players get no new-event, invitation, update, cancellation or
  reminder notification (in-app, email or push): the gates are in
  `createGolfEvent` / `deleteGolfEvent` (`calendar-events.ts`),
  `sendEventInvitations` / `notifyEventUpdate` (`src/lib/calendar/rsvp.ts`), the
  recurring series create and delete fan-outs (`recurring-events.ts`) and the
  reminder cron's query (`api/cron/event-reminders`). Invitations still write
  attendance rows, so who is on the event is unchanged. Tests: `rsvp.test.ts`,
  `golf-events.test.ts`, `event-reminders.test.ts`.
- **RSVP is opt-in; every reply surface follows the flag** (owner, 2026-10-10).
  Every create path sends `requires_rsvp=false` unless the coach turns on
  Require RSVP (Clubhouse and Fairway editors; CoachHelm's practice planner now
  defaults to false; the column default is already `false` in production and the
  baseline). Reads treat null as off (`=== true`). Off hides: Clubhouse detail
  responses, reply badges, player reply, Needs attention, peek count and Nudge,
  home going/awaiting/confirmed, hub RSVP rows (coach query
  `.eq('requires_rsvp',
  true)`, player `replyIsClosed`), sidebar confirmed count; Fairway drawer coach
  summary and people pills, the player's Respond pick, the coach dashboard's
  "N/M confirmed" (`dashboard-data.ts` reads the flag beside the
  `get_coach_today_schedule` RPC); CoachHelm `get_upcoming_events` reply counts.
  Attendance taking stays independent of RSVP. `editRecurringEvent` accepts
  `updates.requiresRsvp`.
- **Only players are invitable.** The golf calendar page passes the editor a
  roster merged with every organisation coach (`role: 'coach'`);
  `FairwayEventEditor` drops coach rows from the invite picker. Attendance
  references `golf_players`, and `checkScheduleConflicts`' shared-team gate
  denies the whole check if one requested id is not a teammate player
  (2026-09-23: a head coach was denied on 14 consecutive event creations).
  Test: `FairwayEventEditor.test.tsx` "coaches are not invitees".
- **Class meetings take no RSVPs and never travel through attendance.**
  `respondToEvent` refuses any `isClassEvent` row with code `class_meeting`;
  `getUserBusyPeriodsWithStatus` skips class rows reached via
  `golf_event_attendance`; the conflict inbox re-resolves class-ness from a
  fresh `golf_events`/`golf_player_classes` read and omits the title when the
  viewer lacks access. A teammate's class is a titleless busy block or
  nothing — never a titled event. The `golf_event_attendance_insert_self` RLS
  policy still lacks an `event_type` check (defense-in-depth migration
  pending owner decision); the app layer is the enforced boundary. Tests:
  `src/test/lib/calendar/availability.test.ts`,
  `src/app/golf/actions/__tests__/conflict-inbox.test.ts`,
  `src/test/golf/actions/rsvp-failure-vs-refusal.test.ts`.
- **A meeting is visible to a player only when they are invited to it**
  (owner-approved 2026-10-18; Clubhouse's `playerSeesMeeting`, Decision B).
  A meeting is `event_type = 'meeting'`; invited means the player has their
  own `golf_event_attendance` row on it. A meeting nobody is invited to is the
  coach's own. Every other event type stays visible to the whole team, invite
  list or not; coaches see every meeting. Fairway applies it in app code
  (`src/lib/calendar/meeting-visibility.ts` + `meeting-invites.ts`) on every
  player read that carries titles: the calendar page and its client range
  fetch (in the query, not after), player Home, the player hub, Travel's
  "Linked to" title, `GET /api/calendar/events`, the single-event calendar
  file `GET /api/calendar/events/<id>/ics` (NA-6), the iCal team feed (admin
  client: owner not a coach of the team ⇒ player view), and busy periods
  (`getUserBusyPeriodsWithStatus`: a meeting is busy time only for its
  invitees). `respondToEvent` refuses a reply to a meeting the player is not
  on ("Event not found"). A failed invite read hides every meeting (server
  reads log `[meetings] invite read failed`; the client range fetch shows its
  retryable range error; busy periods are marked `partial`). Coach reads skip
  the invite read entirely. The database enforces the same rule once the held
  migration `20261018120000_golf_events_meetings_invitees_only.sql` is applied
  (`golf_events_select_team` + `get_player_hub_events`; Realtime payloads
  follow the SELECT policy, so only the migration closes them). Tests:
  `src/lib/calendar/__tests__/meeting-visibility.test.ts` and one
  `*meeting*` test beside each surface; pgTAP: the migration's test of the
  same name under `supabase/tests/rls/`.
- Event state transitions should not skip lifecycle logging when status changes.
- **A failed read never resets or hides attendance** (2026-10-17).
  `updateGolfEventImpl` invites nobody when its existing-attendance read fails
  (the upsert would reset replies to pending) and returns `invitationsError`;
  Fairway's create, series create and update toasts warn on `invitationsError`.
  `getEventRSVPStats` throws on a failed attendance read, so `getEventRSVP`
  returns `success: false` and the People section shows Retry, never "No one
  invited yet"; it shows "N invited" when a viewer gets fewer rows than the
  total. An emptied location or notes on edit is sent as a clear. Series RSVP
  deadlines carry the team zone's offset on the deadline's own date (rows stored
  before this are not backfilled). Tests: `golf-events.test.ts`,
  `FairwayCalendar.saveEvent.test.tsx`, `rsvp-summary-read-failure.test.ts`,
  `recurring-events.test.ts`, `FairwayEventDetailDrawer.test.tsx`.

## UI Contract

- Month, week, day, agenda, and mobile views should render from the same event truth.
- Mobile calendar must use compact event cards/sheets and clear RSVP actions.
- Event detail needs visible status, attendee/RSVP state, documents, and
  conflict warnings where relevant.
- Empty states should distinguish no events from filtered-out events.
- The header should avoid stacking multiple utility rows; lower-priority
  controls should move into sheets/menus.
- The Agenda anchors "Today" into view only when earlier buckets are visible
  above it and the range genuinely changes; on a fresh load past buckets are
  collapsed, "Today" already heads the list, and nothing scrolls — the old
  unconditional anchor pushed the masthead 130–386px off-screen (mobile audit
  2026-09-02, UI-2/UI-3). The event editor scrolls its own error banner into
  view (`role="alert"`) so an end-before-start rejection is never rendered
  above the fold of a scrolled modal (UI-5 / P1-8).

- Time fields (event editor start/end, busy-time editor) are the iOS Clock
  drum on desktop and mobile alike (owner request, 2026-09-10):
  `TimeWheel` in src/components/fairway/controls/wheel-picker.tsx (was removed with Fairway, 2026-11-14) — hour ·
  minute · AM/PM columns, one continuous selection band, snap-on-settle,
  keyboard listbox per column. Minutes are offered at 1-minute granularity
  (the old list stepped by 15). `TimeChooser` (EventWhenFields.tsx) still
  owns the trigger and the duration-from-start label; the drum has no per-row
  label, so the length shows in the popover header beside the chosen time.
  A popover closed via "Done" with nothing chosen commits the time it opened
  on (start + 1 hr for the end field; the next quarter-hour otherwise).

## Known Risk Areas

- Calendar has both premium/editorial and shared/simple component histories; avoid duplicating divergent logic.
- Filtering and event-click behavior have been historical bug areas in `PremiumCalendarClient`.
- iCal/feed code has token security implications.
- Calendar links to travel, qualifiers, classes, and notifications; changes can have broad downstream effects.
- Push notification support for urgent announcements/events may lag behind in-app/email behavior.
- **Class meetings are `golf_events` rows on the TEAM calendar, not a
  side table.** `syncClassToCalendar` (`src/app/golf/actions/calendar-sync.ts`)
  writes one row per class meeting with `event_type = 'class'` (filterable —
  `NOT NULL text`, so `.neq()` cannot silently drop rows) and a
  `[class:<uuid>]` tag inside `description` as the only owner link
  (`created_by` is null). Any sweep of `golf_events` by `team_id` that calls
  the result "someone's schedule" without both filters is wrong — shipped that
  way until a 2026-08-06 fix, when a coach filtering the calendar to their own
  avatar saw the whole roster's classes. `expandRecurringClass` must stay
  bounded by the class's persisted `semester`; an unbounded weekly rule marks
  players busy over the summer. A player sees only their own classes; a coach
  sees the whole team — this deliberately matches `golf_player_classes` RLS,
  don't "fix" it back. (STILL-TRUE-AND-USEFUL, source: auto-memory note
  `class-events-are-team-events.md` dated 2026-08-06; verified 2026-09-05
  against `src/lib/calendar/class-events.ts` and
  `src/app/golf/actions/calendar-sync.ts`, both present.)
- **`golf_events.end_time` for an all-day event is the INCLUSIVE last day at
  UTC midnight, not exclusive.** Comparing it as an instant against a day
  boundary reintroduces the classic "event shows one day early" bug for any
  non-UTC team, because a local day can straddle the UTC-midnight line by
  several hours. `eventDaySpan(ev, timezone)`
  (`src/lib/calendar/timezone.ts`) is the shared, correct comparison — a new
  surface reading `start_time`/`end_time` directly should call it rather than
  writing a seventh copy of the day-math. As of the source note, the coach and
  player dashboard "Today/Upcoming" surfaces still read only `start_time`
  (their fix needs a `p_today_date date` signature change on a
  `SECURITY DEFINER` function) — treat that as open until re-verified.
  (STILL-TRUE-AND-USEFUL, source: auto-memory note
  `instant-overlap-is-not-day-overlap.md` dated 2026-08-17; verified
  2026-09-05 against `src/lib/calendar/timezone.ts`, present; the dashboard
  fix status is unverified since 2026-08-17.)
- **`golf_events` has no `is_mandatory` column.** The concept is
  baseball-only (`baseball_events.is_mandatory` is real). The player-hub RPC
  `get_player_hub_events` returns `is_mandatory: FALSE` hardcoded for golf, by
  design — a bug report describing "editing a mandatory golf event clears its
  mandatory flag" is a false alarm against a stub, not a data bug. See
  `memory/context/golfhelm-database.md` for the schema fact. (STU, source:
  `golf-has-no-mandatory-event-flag.md` dated 2026-08-16.)

## Tests To Prefer

- `src/test/lib/calendar/write-integrity.test.ts`
- `src/test/api/calendar/feed-token-security.test.ts`
- `src/test/api/calendar/feed-last-synced-waituntil.test.ts` — the feed
  route's `last_synced_at` stamp is registered with waitUntil and never rejects
- Browser checks for desktop calendar and mobile RSVP/event sheet behavior.
- RLS tests when event/attendance/feed tables change.

## Related Docs

- `memory/context/golfhelm-features.md`
- `memory/context/golfhelm-database.md`
- `docs/features/CALENDAR_COMPREHENSIVE_IMPLEMENTATION_PLAN.md`

Mobile calendar day cells retain a 44px width and scroll horizontally when the week cannot fit; the
selected date stays visible after selection and resize. Phone hero padding and day-cell height are
compact, with a matching route skeleton. The schedule card uses the same touch-sized day rail and
keeps its date separate from the return-to-today action.

## Calendar composition contract (2026-09-09, redirected)

- Compose with Fairway primitives, not a calendar-local material system.
  Rows that carry several children (event rows, people rows, conflict rows,
  busy-time rows, document rows, the attendance disclosure, the scheduling
  name column and suggestion cards) are `PressTarget` with their own layout;
  `Button` is only for labeled actions and is never reached into (no
  `[&>span]`, no `.buttonRow`). A distinct row = a bordered `bg-surface`
  Surface with `--fw-shadow-card`, `hover:bg-surface-sunken`, and a
  selected state of `border-accent-650` + inset ring. Colored left edges on
  cards remain banned (owner, 2026-09-09).
- `CalendarSurfaces.module.css` keeps only functional calendar vocabulary:
  `.scope` colours, lane/day grid hairlines, busy/class/team/personal blocks,
  `.hatch` (unverified), `.reference`, the selection lens and its
  follow/settle/dragging motion, `.enter` stagger, `.pending`, `.inspector`,
  `.panel` (page ground), and the reduced-motion / reduced-transparency
  blocks. Retired (2026-09-09): `.ground`, `.chipFloat`, `.avatarChip`,
  `.teamChip`, `.buttonRow`, `.paper`, `.well`, `.chrome`, `.dock`, `.float`,
  `.selected`, `.glow`, `.check`, `.attention`, `.row`, `.rowIcon`, `.press`,
  `.rise`. Their consumers use Tailwind tokens directly (`fw-glass-chrome`
  for chrome, bordered `bg-surface` for rows, `bg-accent-650
  text-text-on-accent` for a checked state, `fw-warning-*` for attention).
- Detail drawer (`FairwayEventDetailDrawer`, `EventPeopleSection`): row
  icons are bare emerald glyphs (`text-accent-700`) — a cream disc on a
  cream card washed out, and the owner asked for the green as the accent
  (2026-09-09); only semantic warning/success discs keep a fill. Responses
  is ONE centred `dl` strip — figure over label, hairline dividers, labels
  Accepted / Maybe / No / Pending — not four sunken tiles; the Accepted count
  carries the accent when above zero. The date line is the sans body-sm face
  with an emerald clock, not mono.
- Masthead (`FairwayCalendarHero`): shared `fw-glass-chrome` material with a
  warm bottom rim + the resting whisper (it floats over the list), sticky at
  `--golf-mobile-header-offset` + `--fw-hub-subnav-offset`; it publishes its
  own height as `--fw-calendar-hero-h` on the page column (ResizeObserver).
  Row 1 = the period as a large title (`MMMM` with the year quiet beside it,
  `weekRangeTitleParts` in Week, `EEEE, MMMM d` in Day) — the title is the
  date-jump: a `PressTarget` trigger opening a `PopoverPanel` with the shared
  `CalendarSurface`; picking a day calls `onSelectDate` and closes it — ·
  Today (secondary pill, only when away; carries today's number in a
  decorative calendar glyph outside the name) · More (secondary disc, below
  xl) · the coach's ONE primary action as a labelled button from md up.
  Row 2 = the full-width view `Segmented` in its shared depth presentation ·
  prev/next from md up only. Row 3 = the week strip in Day view only. A
  range fetch in flight is a 2px progress line along the masthead's bottom
  edge (`busy`, with the sr-only live text), not a banner in the list.
- Phone navigation: no arrows. The schedule body (`data-testid="calendar-body"`)
  swipes horizontally (≥56px, ≤40px drift, touch/pen only) to step the
  period; ←/→/T keys and the title's date-jump still work. The body is
  re-keyed per `view|period` and slides in from the direction of time
  (derived from the period keys, so arrows, swipes, strip taps and jumps all
  turn the page the right way; a view change is a cut; reduced motion
  disables it). The coach's phone primary action is a 56px floating `+`
  (`IconButton` primary, lit top edge + `--fw-shadow-raise`) fixed above the
  tab bar (`--fw-mobile-nav-height` + 1rem), rendered by `FairwayCalendar`.
- People entry (`FairwayCalendarMemberRail`): ONE raised row
  (`rounded-[16px]`, hairline, `--fw-shadow-card`): the summary
  (AvatarGroup max 2 · "Team schedule" / "Comparing N" · detail · chevron) is
  a `PressTarget` that IS the People menu trigger (`aria-label="People"`);
  Clear while comparing (ghost text, the only other thing inside the row).
  Nothing else nests in the row: on a phone "Compare schedules…" lives in
  the People menu; from md a labelled secondary Compare button stands BESIDE
  the row (`hidden md:inline-flex`), never inside it. Three distinct actions
  — team schedule, open a person, include in a comparison — never one avatar
  meaning all three. The People menu is matte cream under a sunken header
  closed by a strong rule (no green band; owner 2026-09-28).
- Default view is DAY (owner 2026-09-27): `FairwayDayTimeGrid`, a 24-hour
  time grid (64px per hour) inside its own scroller fitted to the viewport.
  Timed events are blocks positioned by the TEAM clock (`zonedMinuteOfDay`,
  `formatEventTime` with the team zone) and sized by duration; overlapping
  events split into side-by-side lanes (`layoutDayBlocks`); a block is never
  shorter than a 44px tap target and the layout reserves that height plus a
  2px gap (blocks that meet, stacked or side by side, sit 2px apart). Each
  block is a solid fill in its type's colour (`typeTone().fill`: the pastel
  tint deepened with 18% of its own ink) with the ink as a 3px bar down the
  left edge; title in text-primary semibold 14px, "time · location" in
  text-secondary 13px. Past events keep their colour (owner 2026-09-28: the
  old receded beige read as empty placeholders); cancelled ones drop to the
  sunken ground, struck through. A block's label is `sticky top-0` inside the
  block (the block is `overflow-clip`, never `overflow-hidden`, which would
  stop the stick), so a tall block scrolled half out of view still names
  itself. All-day events sit in a sunken band above the hours with "Day N of
  M" for multi-day spans (membership from `eventDaySpan`, so the Fall
  Invitational shows on Oct 2 and Oct 3 only). The header is a sunken band
  (no green; owner 2026-09-28): the date in a disc (green only on today),
  "Today" / "Tomorrow" / weekday with the date, the event count and scheduled
  hours as big figures with small labels, and on today "Now …", "Up next …
  at 6:00 PM" or "All done for today". The now-line (`role="separator"`,
  "Now, 10:58 PM") and its gutter pill appear only on the team's today, from
  the mount clock (never SSR), ticking on the minute. The grid opens with an
  hour of lead (`scrollAnchorMinute`): on today at the start of the event
  that is on, else at now when the next event also fits in the window under
  it, else (and always before 6 AM) at the next event, so a 12:30 AM load
  opens on the 7 AM lift, not on the night; on a today that is all done at
  the first event, on any other day at its first event, on an empty day at
  7 AM; once per day shown, after the scroller has its fitted height, and
  once more when a still-loading empty day gets its events. The fitted
  scroller ends above the coach's floating actions (Ask CoachHelm from md,
  the new-event button on a phone), so neither covers an hour. The Day
  view's week strip picks the day (`FairwayCalendar.dayStrip.test.tsx`).
  Agenda, Week and Month are one tap away; the Agenda tests select Agenda
  explicitly.
- Week (md and up) is `FairwayWeekTimeGrid`: seven day columns on the Day
  grid's time axis (`timeGrid.tsx` and its block are shared), a sunken
  header row closed by a strong hairline, of day buttons (big date figures,
  today's in the green disc, `aria-current="date"`, a dot per event type; a
  press opens that day in Day), all-day events as ONE bar across the days
  they cover (`layoutAllDaySegments`; the Fall Invitational spans Fri–Sat),
  weekend columns a step sunken, and the now-line in today's column. A phone
  keeps the week-scoped list.
- Month (sm and up) is `FairwayMonthGrid`: a sunken header counts the
  focused month's events ("7 events in September"; days outside the month
  don't count) with a plain legend of types and counts (`summarizeMonth`),
  over a sunken weekday row closed by a strong hairline, then one row per
  week. All-day and multi-day events are ONE bar per week row across their
  days (`layoutMonthWeek`: bars first, then timed chips by start time, fewest
  lanes); bars and timed chips are painted exactly like the Day and Week
  blocks (`typeToneClasses().vars`, the same fill and ink as `typeTone`,
  pinned by `eventPresentation.test.ts`, with the ink bar); class chips keep
  the owner's identity tint and initials. Rows share one height fitted to
  the window (96–164px), so the month and this week's row are on screen; a
  day holding more than fits says "+N more" and opens that day. Today is
  marked only by its date in the green disc; weekends and out-of-month days
  sit on the sunken ground, out-of-month dates muted, their events not. The
  phone month (`FairwayMonthOverview`) wears the same sunken header. Each
  day's date strip is the one target that opens it.
  Availability overlays replace team events and the legend names the people.
- Agenda: month-scoped — its visible window is the title's calendar month
  and prev/next step by month (`Previous month` / `Next month`); the empty
  state names the period ("Nothing in September 2026") in a compact
  (`subtle`) EmptyState, never a full-screen card. Week view titles its
  exact Sunday-start range ("Sep 6 – 12, 2026", `weekRangeTitle`) and its
  empty state names the week. Day headings pin under the masthead while
  their day scrolls (`sticky`, top = bar offsets + `--fw-calendar-hero-h`,
  translucent canvas + blur, opaque under reduced transparency); Today /
  Tomorrow carry their calendar date beside the heading, days within the
  coming week a quiet "in N days" cue. Each day is ONE raised group card
  (`rounded-[16px]`, lit top edge + `--fw-shadow-soft`) of rows divided by
  hairlines (0.5px on 2x screens). Today's group carries a now-line
  (`role="separator"`, "Now, 3:30 PM" in the team zone) at its sorted
  position — after what has started, before what is next — seeded from
  `nowRef` and ticking by the minute only after mount. Rows show the start
  with its meridiem and the end time beneath on every width; a touch press
  tints the row.
- Scheduling name column: 116px on phones showing the first name whole
  (full name from `sm` and in the accessible label), 120px from md. A day heading and
  ONE grouped Surface of rows divided by hairlines; "Show N earlier events"
  is a ghost action with the real count.
  Phone Month view is `CalendarSurface` (DayPicker) under the same sunken
  month header, as one raised card with sans tabular day numbers (never the
  mono face): each day shows up to three dots, one per event type in its tint
  (from `eventDaySpan`, so Travel home dots Saturday Oct 3, not Sunday), and
  the selected day's events sit beneath; a day tap never switches view.
  Desktop month keeps a single day target per cell (its date strip). The week
  strip marks every day a multi-day event runs (same `eventDaySpan`).
- Player: "Needs your reply → Respond" is a contextual row next to the
  schedule, not a header CTA.
- Not yet done (Phase C): desktop context rail (Spine & Stage),
  event-to-detail continuity, physical-device / dark / large-text checks.

## Clubhouse view (the Clubhouse UI flag in `config/feature-flags.yml`, 2026-09-29)

Behind the flag, `/golf/dashboard/calendar` renders the Clubhouse Calendar (`src/clubhouse/routes/calendar.tsx`)
for coaches and players instead of `FairwayCalendar`. Contract differences:

- Loader: `src/clubhouse/data/calendar.ts` reads the anchor's month window (padded two weeks back, six ahead), not ±3 months. Times resolve in the team timezone server-side; all-day rows keep their stored date. Attendance (`golf_event_attendance`) is chunked and paginated.
- State is URL-driven: `?view=day|week|month|agenda&date=YYYY-MM-DD&event=<id>`.
- Writes reuse the existing actions unchanged (`createGolfEvent`, `updateGolfEvent`, `deleteGolfEvent`, `createRecurringEvent`, `editRecurringEvent`, `deleteRecurringEvent`, `respondToEvent`, `markAttendance`, `getAttendanceReport`, `getCalendarFeeds`, `createCalendarFeed`), passing the team zone's offset for the event date as `timezoneOffset`.
- Change marks (P-14, held until migration `20261025080000_golf_events_change_marks.sql` is applied): `golf_events.metadata.change` is written only by that migration's change-mark trigger (clients cannot write it); the Calendar, Home and the iCal team feed read it for 72 hours after the last edit or until the event ends. Version B: nothing is pushed to players; the coach's Message players button prefills Messages. Words come from `src/lib/calendar/change-mark.ts`; the feed leads an event's DESCRIPTION with `feedLine` while the mark is live (`src/lib/calendar/change-feed.ts`), for every team (the Clubhouse team check went with Fairway, 2026-11-14). Device-only Got it is the `ch_marks` cookie.
- Players never see a teammate's class, matching `attributeClassEvents`. Overlaps shown to coaches are computed from the loaded events and classes, not the conflict inbox.
- `?new=1` opens the event editor once (Home's "New event"); the param is dropped from the URL after it opens.
- `?new=1&with=<playerId>` (Roster's Plan 1:1, D-52; `golf_players.id`, coaches only):
  - The editor opens as a **meeting** with **only that player invited**.
  - If the Calendar doesn't list that player (not an active member of the team), nobody is invited: the id is dropped, never widened to the whole team, so a stale link can't notify everyone.
  - Plain `?new=1` still invites every active player.
  - `with` leaves the URL together with `new`.
  - The seed is `EditorSeed.type` / `EditorSeed.invite` (`src/clubhouse/screens/calendar/editor.tsx`), passed through `ClubhouseCalendarRoute({ withPlayer })` and `Calendar({ initialWith })`.
  - Tests: `src/clubhouse/__tests__/calendar.test.tsx` › "Calendar · seeds from other pages" (commit 88a36e2d4).
- Checklist and decisions: `docs/clubhouse/screens/calendar.md`, `docs/clubhouse/PROGRESS.md` (D-8 to D-12).
