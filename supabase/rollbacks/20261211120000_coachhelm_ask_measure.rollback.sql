-- ROLLBACK for 20261211120000_coachhelm_ask_measure.sql.
--
-- Approval and deployment record to update on apply: supabase/migrations/HELD.md, the row for this migration.
--
-- WHAT ROLLING BACK COSTS, AND IT DELETES ROWS: every rating in golf_coachhelm_chat_feedback and the five measurement
-- columns of golf_coachhelm_llm_calls (with what they hold) are dropped. Count them first and keep the count with the
-- deployment record:
--   select count(*), count(*) filter (where rating = 'down') from public.golf_coachhelm_chat_feedback;
--   select count(*) from public.golf_coachhelm_llm_calls where first_text_ms is not null or surface is not null;
-- The app keeps working afterwards: rateAnswer answers `unavailable` (42P01) and the ledger writes its rows without the
-- columns (42703 / PGRST204), as before the migration. Each chat turn's own stored measure (ui_parts) is untouched.

BEGIN;
SET LOCAL lock_timeout = '3s';

DROP TABLE IF EXISTS public.golf_coachhelm_chat_feedback;

ALTER TABLE public.golf_coachhelm_llm_calls
DROP COLUMN IF EXISTS cache_read_tokens,
DROP COLUMN IF EXISTS cache_write_tokens,
DROP COLUMN IF EXISTS first_text_ms,
DROP COLUMN IF EXISTS surface,
DROP COLUMN IF EXISTS stop_reason;

COMMIT;

-- Verification (expect one row):
-- select 1 where to_regclass('public.golf_coachhelm_chat_feedback') is null
--   and not exists (select 1 from information_schema.columns where table_schema = 'public'
--   and table_name = 'golf_coachhelm_llm_calls' and column_name = 'first_text_ms');
