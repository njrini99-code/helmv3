-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Written 11 Dec 2026 from the production error watch: the model-call ledger
--   refused the Classes schedule import's row twice on 10 Dec (~1:59 AM ET,
--   Postgres 23514 on golf_coachhelm_llm_calls_task_check), because the
--   import writes task 'schedule_vision' and the CHECK does not list it.
--
-- Apply: npm run db:apply --
--   supabase/migrations/20261211090000_coachhelm_llm_calls_schedule_vision.sql
--   after npm run test:rls passes (the pgTAP file is
--   supabase/tests/rls/coachhelm_llm_calls_schedule_vision.sql).
--
-- Risk: LOW. One CHECK constraint on public.golf_coachhelm_llm_calls is
--   replaced by a wider one: the six task values accepted today stay
--   accepted and one is added, so every existing row stays valid. No column,
--   policy, grant or index changes. Same shape as 20261111090000, which
--   widened the same constraint: dropped and added again in the one
--   transaction db:apply gives the file; adding it scans an append-only log
--   of a few thousand rows under its lock (milliseconds); lock_timeout bounds
--   the wait for the lock at 3s.
--
-- What: task also accepts
--   'schedule_vision'  the vision call that reads a coach's or player's class
--                      schedule from an uploaded image (Classes, "Import from
--                      a picture"). It is the only image call in the app and
--                      it was unmetered: no row at all until now.
--
-- RLS: unchanged (llm_calls_coach_read: a coach reads their own rows; these
--   rows carry coach_id null and player_id set, written with the service
--   role, so no coach reads them through that policy). Grants unchanged.
--
-- Code that writes it: src/lib/golf/schedule-vision.ts (recordVisionSpend).
--   The import runs WITHOUT this migration: a refused row is reported as a
--   warning (action golf.scheduleVision.ledger) and the coach still gets
--   their classes. After applying, the next import writes its row; no deploy
--   is needed and none is implied.
--
-- ORDER: after 20261111090000 (the last migration to replace this
--   constraint).
--
-- VERIFY: select 1 where exists (select 1 from pg_catalog.pg_constraint
-- VERIFY:   where conrelid = 'public.golf_coachhelm_llm_calls'::regclass
-- VERIFY:   and conname = 'golf_coachhelm_llm_calls_task_check'
-- VERIFY:   and convalidated
-- VERIFY:   and pg_get_constraintdef(oid) like '%schedule_vision%'
-- VERIFY:   and pg_get_constraintdef(oid) like '%player_chat%'
-- VERIFY:   and pg_get_constraintdef(oid) like '%chat_suggestions%'
-- VERIFY:   and pg_get_constraintdef(oid) like '%round_review_narrative%');
--
-- ROLLBACK (one transaction; supabase/rollbacks/
--   20261211090000_coachhelm_llm_calls_schedule_vision.rollback.sql):
-- ROLLBACK: delete from public.golf_coachhelm_llm_calls where task =
--   'schedule_vision';
-- ROLLBACK: alter table public.golf_coachhelm_llm_calls drop constraint
--   golf_coachhelm_llm_calls_task_check; then add it again with the six
--   earlier values.
--   Cost of rolling back: the schedule_vision rows are deleted, which is
--   what the ledger held before this migration (nothing). The narrower
--   constraint cannot be added while a row carries the new value, which is
--   why the delete comes first.

-- No BEGIN or COMMIT in this file: db:apply runs the whole file and its ledger
-- row in one transaction, and a COMMIT here would close that transaction
-- before the ledger row is written.
SET lock_timeout = '3s';

ALTER TABLE public.golf_coachhelm_llm_calls
DROP CONSTRAINT IF EXISTS golf_coachhelm_llm_calls_task_check;

ALTER TABLE public.golf_coachhelm_llm_calls
-- An append-only log of a few thousand rows: the scan this takes is
-- milliseconds, and NOT VALID plus VALIDATE would be a second statement for
-- no gain (see Risk above, and 20261111090000).
-- squawk-ignore constraint-missing-not-valid
ADD CONSTRAINT golf_coachhelm_llm_calls_task_check
CHECK (task = any(ARRAY[
    'round_review'::text,
    'hero_narrative'::text,
    'coach_chat'::text,
    'round_review_narrative'::text,
    'player_chat'::text,
    'chat_suggestions'::text,
    'schedule_vision'::text
]));
