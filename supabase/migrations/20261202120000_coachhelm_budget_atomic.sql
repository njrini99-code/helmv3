-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Written 2 Dec 2026 on branch agent/coachhelm-fixes (PR #2723), for the peer review of the CoachHelm budget
--   (finding 2). Not applied anywhere, not run against any shared database. Applied only on the owner's own yes
--   for this file.
--
-- Apply: npm run db:apply --
--   supabase/migrations/20261202120000_coachhelm_budget_atomic.sql
--   after npm run test:rls passes on a local stack (pgTAP:
--   supabase/tests/rls/coachhelm_budget_atomic.sql). Either order with the app deploy works: the app calls the
--   two functions and falls back to its compare-and-swap on the table while they are missing (PostgREST
--   PGRST202 or Postgres 42883), re-checking about once a minute, so no deploy has to wait for this file.
--
-- Risk: LOW. Two new functions, no table change, no data change. Nothing runs until the app calls them.
--
-- What: golf_coachhelm_reserve_budget claims an estimate of a day's budget in ONE statement:
--   UPDATE ... SET spent_usd = spent_usd + estimate WHERE spent_usd + estimate <= budget_usd AND budget_usd > 0
--   RETURNING. Postgres takes the row lock for that UPDATE, so two turns that start together cannot both pass
--   on the same remaining dollars, with no retry loop, and the arithmetic is on numeric (exact), not on a
--   float the app read and sent back to match. It reports 'claimed', 'exhausted' (nothing written) or 'missing'
--   (no row for the day yet and no budget supplied to seed one with).
--   golf_coachhelm_adjust_budget adds a delta to the day's spend and a task subtotal in one statement (never
--   below zero), seeding the day's row when it is given the budget to seed it with. It is what a turn's
--   settle (claim replaced by real cost) and recordSpend use.
--
-- Access: both functions are service_role only (the app calls them with the admin client).
--
-- ROLLBACK: supabase/rollbacks/20261202120000_coachhelm_budget_atomic.rollback.sql (drops both functions; the app
-- ROLLBACK: falls back to its compare-and-swap on the table, as before this file).
--
-- VERIFY: select 1 where to_regprocedure(
-- VERIFY: 'public.golf_coachhelm_reserve_budget(uuid,date,numeric,numeric)') is not null;
-- VERIFY: select 1 where to_regprocedure(
-- VERIFY: 'public.golf_coachhelm_adjust_budget(uuid,date,numeric,text,numeric,numeric)') is not null;
-- VERIFY: select 1 where not has_function_privilege('anon',
-- VERIFY: 'public.golf_coachhelm_reserve_budget(uuid,date,numeric,numeric)', 'EXECUTE');
-- VERIFY: select 1 where not has_function_privilege('authenticated',
-- VERIFY: 'public.golf_coachhelm_adjust_budget(uuid,date,numeric,text,numeric,numeric)', 'EXECUTE');
-- VERIFY: select 1 where has_function_privilege('service_role',
-- VERIFY: 'public.golf_coachhelm_reserve_budget(uuid,date,numeric,numeric)', 'EXECUTE');

set local lock_timeout = '3s';

create or replace function public.golf_coachhelm_reserve_budget(
    p_coach_id uuid,
    p_date date,
    p_estimate numeric,
    p_budget_if_new numeric default null
)
returns table (outcome text, spent numeric, budget numeric)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
    v_spent numeric;
    v_budget numeric;
begin
    if p_estimate is null or p_estimate < 0 then
        raise exception 'golf_coachhelm_reserve_budget: estimate must be zero or more'
            using errcode = '22023';
    end if;

    -- The first claim of a day seeds its row, when the caller says what budget to seed it with. A concurrent
    -- first claim loses this insert and goes on to the update below.
    if p_budget_if_new is not null then
        insert into public.golf_coachhelm_llm_budget (coach_id, date, spent_usd, budget_usd)
        values (p_coach_id, p_date, 0, p_budget_if_new)
        on conflict (coach_id, date) do nothing;
    end if;

    update public.golf_coachhelm_llm_budget as b
    set
        spent_usd = b.spent_usd + p_estimate,
        updated_at = now()
    where
        b.coach_id = p_coach_id
        and b.date = p_date
        and b.budget_usd > 0
        and b.spent_usd + p_estimate <= b.budget_usd
    returning b.spent_usd, b.budget_usd into v_spent, v_budget;

    if found then
        return query select 'claimed'::text, v_spent, v_budget;
        return;
    end if;

    select b.spent_usd, b.budget_usd
    into v_spent, v_budget
    from public.golf_coachhelm_llm_budget as b
    where b.coach_id = p_coach_id and b.date = p_date;

    if not found then
        return query select 'missing'::text, 0::numeric, 0::numeric;
        return;
    end if;

    return query select 'exhausted'::text, v_spent, v_budget;
end;
$$;

create or replace function public.golf_coachhelm_adjust_budget(
    p_coach_id uuid,
    p_date date,
    p_delta numeric,
    p_task text,
    p_task_usd numeric,
    p_budget_if_new numeric default null
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
    update public.golf_coachhelm_llm_budget as b
    set
        spent_usd = greatest(0, b.spent_usd + p_delta),
        task_class_usage = jsonb_set(
            b.task_class_usage,
            array[p_task],
            to_jsonb(coalesce((b.task_class_usage ->> p_task)::numeric, 0) + p_task_usd),
            true
        ),
        updated_at = now()
    where b.coach_id = p_coach_id and b.date = p_date;

    if found then
        return true;
    end if;

    -- No row for the day and nothing to seed it with: the caller resolves the budget and calls again.
    if p_budget_if_new is null then
        return false;
    end if;

    insert into public.golf_coachhelm_llm_budget as b (coach_id, date, spent_usd, budget_usd, task_class_usage)
    values (p_coach_id, p_date, greatest(0, p_delta), p_budget_if_new, jsonb_build_object(p_task, p_task_usd))
    on conflict (coach_id, date) do update
    set
        spent_usd = greatest(0, b.spent_usd + p_delta),
        task_class_usage = jsonb_set(
            b.task_class_usage,
            array[p_task],
            to_jsonb(coalesce((b.task_class_usage ->> p_task)::numeric, 0) + p_task_usd),
            true
        ),
        updated_at = now();
    return true;
end;
$$;

revoke all on function public.golf_coachhelm_reserve_budget(uuid, date, numeric, numeric)
from public, anon, authenticated;
grant execute on function public.golf_coachhelm_reserve_budget(uuid, date, numeric, numeric)
to service_role;

revoke all on function public.golf_coachhelm_adjust_budget(uuid, date, numeric, text, numeric, numeric)
from public, anon, authenticated;
grant execute on function public.golf_coachhelm_adjust_budget(uuid, date, numeric, text, numeric, numeric)
to service_role;
