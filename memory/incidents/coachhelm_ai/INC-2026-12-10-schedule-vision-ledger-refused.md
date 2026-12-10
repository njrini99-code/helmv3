# INC-2026-12-10: every schedule-vision ledger row is refused, silently

- Feature: `coachhelm_ai`
- Also affects: `calendar_events`
- Surface: `golf.scheduleVision.extract` (Classes schedule import, `src/lib/golf/schedule-vision.ts`)
- Fingerprints: none in admin_events (the refusal was swallowed); Sentry JAVASCRIPT-NEXTJS-1NC (2 events, 2026-12-10 06:59Z)
- Status: visibility fixed on branch agent/health-20261210-1702 (desktop health routine, 2026-12-10); schema fix is R3, awaiting owner
- First seen: 2026-12-10T06:59Z
- Last seen: 2026-12-10T06:59Z; 2 occurrences (one import: the extraction and the day-verification read)

## Symptom

A Classes schedule import ran two Opus image calls. Both `golf_coachhelm_llm_calls`
inserts failed with 23514 (the table's `task` CHECK constraint). The import
itself succeeded. Nothing reached the Bridge: the ledger shows $0 for the most
expensive call in the app, and `checkBudget` cannot see it.

## Root cause

`recordVisionSpend()` writes `task: 'schedule_vision'`. Neither production's
constraint nor the declared schema (`supabase/schemas/golf/10_tables.sql:439`)
allows that value; the last widening
(`20261111090000_coachhelm_llm_calls_chat_tasks.sql`) added only the chat tasks.
The insert's `{ error }` was never read, so the refusal was invisible except as
a Sentry Postgres span.

## Fix

1. This branch (R1, code): the insert's `error` is read and reported with
   `logServerError(..., { action: 'golf.scheduleVision.ledger' }, 'warning')`.
   The import still never fails on accounting. Until (2) lands, each import now
   writes one Bridge warning, which is the intended signal.
2. R3, owner decision (not in this PR): a forward migration that drops and
   re-adds the `task` CHECK constraint on `golf_coachhelm_llm_calls` with `'schedule_vision'`
   added, mirrored in `supabase/schemas/golf/10_tables.sql`, then
   `npm run db:types`.

## Regression tests

- src/lib/golf/__tests__/schedule-vision-transport.test.ts: "a refused ledger row is reported, never silent" (a 23514 insert error logs a warning and the import still returns; a clean insert logs nothing).

## Replay

- replay/manifests/schedule-vision-ledger-refused-2026-12-10.yml
