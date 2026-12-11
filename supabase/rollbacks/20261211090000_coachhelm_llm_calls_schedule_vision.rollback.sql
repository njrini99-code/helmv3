-- ROLLBACK for 20261211090000_coachhelm_llm_calls_schedule_vision.sql.
--
-- Prior definition, captured from production (qmnssrrolpinvwjjnufo) on 2026-12-11 with pg_get_constraintdef:
--   CHECK ((task = ANY (ARRAY['round_review'::text, 'hero_narrative'::text, 'coach_chat'::text,
--     'round_review_narrative'::text, 'player_chat'::text, 'chat_suggestions'::text])))
--
-- Approval and deployment record to update on apply: supabase/migrations/HELD.md, the row for this migration.
--
-- WHAT ROLLING BACK COSTS, AND IT DELETES ROWS: the narrower constraint cannot be added while any row carries
-- 'schedule_vision', so this file first DELETES those rows (before the forward migration that call wrote no row at all).
-- Count them first and keep the count with the deployment record:
--   select count(*), sum(cost_usd) from public.golf_coachhelm_llm_calls where task = 'schedule_vision';
-- The schedule import keeps working afterwards (src/lib/golf/schedule-vision.ts reports the refused row as a warning and
-- carries on).

BEGIN;
SET LOCAL lock_timeout = '3s';

DELETE FROM public.golf_coachhelm_llm_calls
WHERE task = 'schedule_vision';

ALTER TABLE public.golf_coachhelm_llm_calls
DROP CONSTRAINT IF EXISTS golf_coachhelm_llm_calls_task_check;

ALTER TABLE public.golf_coachhelm_llm_calls
ADD CONSTRAINT golf_coachhelm_llm_calls_task_check
CHECK (task = any(ARRAY[
    'round_review'::text,
    'hero_narrative'::text,
    'coach_chat'::text,
    'round_review_narrative'::text,
    'player_chat'::text,
    'chat_suggestions'::text
]));

COMMIT;

-- Verification (expect one row):
-- select 1 where pg_get_constraintdef((select oid from pg_constraint where conname = 'golf_coachhelm_llm_calls_task_check'
--   and conrelid = 'public.golf_coachhelm_llm_calls'::regclass)) not like '%schedule_vision%';
