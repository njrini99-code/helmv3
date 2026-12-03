-- ROLLBACK for supabase/migrations/20261202120000_coachhelm_budget_atomic.sql
--
-- Forward change (held; not applied anywhere when this file was written): two
-- new functions,
-- public.golf_coachhelm_reserve_budget(uuid, date, numeric, numeric) and
-- public.golf_coachhelm_adjust_budget(uuid, date, numeric, text, numeric,
-- numeric). No table, column, policy or
-- row changed, so nothing else needs undoing.
--
-- Prior state: neither function existed. WHAT THIS ROLLBACK COSTS: nothing is
-- lost. The app notices the
-- functions are gone (PostgREST PGRST202 or Postgres 42883) and goes back to
-- its compare-and-swap on
-- golf_coachhelm_llm_budget, within about a minute.

set local lock_timeout = '3s';

drop function if exists public.golf_coachhelm_reserve_budget(
    uuid, date, numeric, numeric
);
drop function if exists public.golf_coachhelm_adjust_budget(
    uuid, date, numeric, text, numeric, numeric
);
