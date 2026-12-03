-- pgTAP contract for 20261202150000_coachhelm_budget_atomic.sql (held).
--
-- Two service-role-only functions make a CoachHelm day's budget claim
-- atomic. golf_coachhelm_reserve_budget claims an estimate in one UPDATE
-- that only matches while spent + estimate fits the budget (exact numeric
-- arithmetic, so 0.1 + 0.2 fits 0.3); golf_coachhelm_adjust_budget adds a
-- delta and a task subtotal in one statement, never below zero, and seeds
-- the day's row when it is given the budget to seed it with.
--
-- The budget table's coach_id has a foreign key to golf_coaches; the
-- scenarios turn foreign keys off for this transaction
-- (session_replication_role = replica) so no coach row needs building. Each
-- scenario uses its own coach id.
--
-- Plan: 8 privileges + 12 behaviour = 20.

BEGIN;
\ir _helpers.sql

SELECT plan(20);

SELECT has_function(
    'public', 'golf_coachhelm_reserve_budget',
    ARRAY['uuid', 'date', 'numeric', 'numeric'],
    'the reserve function exists'
);
SELECT has_function(
    'public', 'golf_coachhelm_adjust_budget',
    ARRAY['uuid', 'date', 'numeric', 'text', 'numeric', 'numeric'],
    'the adjust function exists'
);

SELECT ok(
    NOT has_function_privilege(
        'anon',
        'public.golf_coachhelm_reserve_budget'::regproc,
        'EXECUTE'
    ),
    'anon cannot reserve'
);
SELECT ok(
    NOT has_function_privilege(
        'authenticated',
        'public.golf_coachhelm_reserve_budget'::regproc,
        'EXECUTE'
    ),
    'authenticated cannot reserve'
);
SELECT ok(
    has_function_privilege(
        'service_role',
        'public.golf_coachhelm_reserve_budget'::regproc,
        'EXECUTE'
    ),
    'the service role may reserve'
);
SELECT ok(
    NOT has_function_privilege(
        'anon',
        'public.golf_coachhelm_adjust_budget'::regproc,
        'EXECUTE'
    ),
    'anon cannot adjust'
);
SELECT ok(
    NOT has_function_privilege(
        'authenticated',
        'public.golf_coachhelm_adjust_budget'::regproc,
        'EXECUTE'
    ),
    'authenticated cannot adjust'
);
SELECT ok(
    has_function_privilege(
        'service_role',
        'public.golf_coachhelm_adjust_budget'::regproc,
        'EXECUTE'
    ),
    'the service role may adjust'
);

SET LOCAL session_replication_role = replica;

-- Short names for the scenarios below. Every call is its own statement: a
-- subquery in the same statement would read the table as it was before.
CREATE FUNCTION pg_temp.reserve(
    p_coach uuid, p_estimate numeric, p_budget numeric DEFAULT NULL
) RETURNS text LANGUAGE sql AS $$
    SELECT outcome || ':' || spent::text
    FROM public.golf_coachhelm_reserve_budget(
        p_coach, '2026-12-02'::date, p_estimate, p_budget
    )
$$;

CREATE FUNCTION pg_temp.adjust(
    p_coach uuid, p_delta numeric, p_task_usd numeric,
    p_budget numeric DEFAULT NULL
) RETURNS boolean LANGUAGE sql AS $$
    SELECT public.golf_coachhelm_adjust_budget(
        p_coach, '2026-12-02'::date, p_delta, 'coach_chat', p_task_usd,
        p_budget
    )
$$;

CREATE FUNCTION pg_temp.spent(p_coach uuid) RETURNS numeric
LANGUAGE sql AS $$
    SELECT spent_usd FROM public.golf_coachhelm_llm_budget
    WHERE coach_id = p_coach AND date = '2026-12-02'::date
$$;

CREATE FUNCTION pg_temp.subtotal(p_coach uuid) RETURNS text
LANGUAGE sql AS $$
    SELECT task_class_usage ->> 'coach_chat'
    FROM public.golf_coachhelm_llm_budget
    WHERE coach_id = p_coach AND date = '2026-12-02'::date
$$;

-- Coach A: a day that does not exist yet, then seeded by the first claim,
-- then filled exactly, then refused.
SELECT is(
    pg_temp.reserve('aaaaaaaa-0000-4000-8000-000000000001', 0.05),
    'missing:0',
    'a day with no row and no budget to seed it with reports missing'
);
SELECT is(
    pg_temp.reserve('aaaaaaaa-0000-4000-8000-000000000001', 0.05, 3),
    'claimed:0.05',
    'the first claim seeds the day and holds the estimate'
);
SELECT is(
    pg_temp.reserve('aaaaaaaa-0000-4000-8000-000000000001', 2.95),
    'claimed:3.00',
    'a claim that fills the budget exactly is allowed'
);
SELECT is(
    pg_temp.reserve('aaaaaaaa-0000-4000-8000-000000000001', 0.000001),
    'exhausted:3.00',
    'one micro more is refused, and the day is left as it was'
);

-- Coach B: a switched-off budget refuses everything.
INSERT INTO public.golf_coachhelm_llm_budget (coach_id, date, budget_usd)
VALUES ('aaaaaaaa-0000-4000-8000-000000000002', '2026-12-02'::date, 0);
SELECT is(
    pg_temp.reserve('aaaaaaaa-0000-4000-8000-000000000002', 0),
    'exhausted:0',
    'a budget of zero refuses even a claim of nothing'
);

-- Coach C: exact arithmetic. A float calls 0.1 + 0.2 more than 0.3.
INSERT INTO public.golf_coachhelm_llm_budget (coach_id, date, budget_usd)
VALUES ('aaaaaaaa-0000-4000-8000-000000000003', '2026-12-02'::date, 0.3);
DO $$
BEGIN
    PERFORM pg_temp.reserve('aaaaaaaa-0000-4000-8000-000000000003', 0.1);
END $$;
SELECT is(
    pg_temp.reserve('aaaaaaaa-0000-4000-8000-000000000003', 0.2),
    'claimed:0.3',
    '0.1 then 0.2 fits a budget of 0.3'
);

-- Adjust (coach A, at 3.00): give a claim back, keep a task subtotal, never
-- go below zero.
DO $$
BEGIN
    PERFORM pg_temp.adjust('aaaaaaaa-0000-4000-8000-000000000001', -1.0, 0.02);
END $$;
SELECT is(
    pg_temp.spent('aaaaaaaa-0000-4000-8000-000000000001'),
    2.00::numeric,
    'a settle that spent less than it claimed gives the difference back'
);
SELECT is(
    pg_temp.subtotal('aaaaaaaa-0000-4000-8000-000000000001'),
    '0.02',
    'the task subtotal is written'
);
DO $$
BEGIN
    PERFORM pg_temp.adjust('aaaaaaaa-0000-4000-8000-000000000001', 0.01, 0.01);
END $$;
SELECT is(
    pg_temp.subtotal('aaaaaaaa-0000-4000-8000-000000000001'),
    '0.03',
    'the task subtotal accumulates'
);
DO $$
BEGIN
    PERFORM pg_temp.adjust('aaaaaaaa-0000-4000-8000-000000000001', -100, 0);
END $$;
SELECT is(
    pg_temp.spent('aaaaaaaa-0000-4000-8000-000000000001'),
    0::numeric,
    'spend never goes below zero'
);

-- Coach D: no row for the day.
SELECT is(
    pg_temp.adjust('aaaaaaaa-0000-4000-8000-000000000004', 0.1, 0.1),
    FALSE,
    'with no row and no budget to seed it with, nothing is written'
);
DO $$
BEGIN
    PERFORM pg_temp.adjust('aaaaaaaa-0000-4000-8000-000000000004', 0.1, 0.1, 3);
END $$;
SELECT is(
    pg_temp.spent('aaaaaaaa-0000-4000-8000-000000000004'),
    0.1::numeric,
    'given the budget, it seeds the day with the spend'
);

SELECT finish();
ROLLBACK;
