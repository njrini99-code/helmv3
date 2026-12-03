-- pgTAP contract for 20261202120000_coachhelm_budget_atomic.sql (held).
--
-- Two service-role-only functions make a CoachHelm day's budget claim atomic. golf_coachhelm_reserve_budget claims an estimate in
-- one UPDATE that only matches while spent + estimate fits the budget (exact numeric arithmetic, so 0.1 + 0.2 fits 0.3);
-- golf_coachhelm_adjust_budget adds a delta and a task subtotal in one statement, never below zero, and seeds the day's row
-- when it is given the budget to seed it with.
--
-- The budget table's coach_id has a foreign key to golf_coaches; the scenarios turn foreign keys off for this transaction
-- (session_replication_role = replica) so no coach row needs building. Each scenario uses its own coach id.
--
-- Plan: 8 privileges + 12 behaviour = 20.

BEGIN;
\ir _helpers.sql

SELECT plan(20);

SELECT has_function('public', 'golf_coachhelm_reserve_budget', ARRAY['uuid', 'date', 'numeric', 'numeric'], 'the reserve function exists');
SELECT has_function('public', 'golf_coachhelm_adjust_budget', ARRAY['uuid', 'date', 'numeric', 'text', 'numeric', 'numeric'], 'the adjust function exists');

SELECT ok(NOT has_function_privilege('anon', 'public.golf_coachhelm_reserve_budget(uuid,date,numeric,numeric)', 'EXECUTE'), 'anon cannot reserve');
SELECT ok(NOT has_function_privilege('authenticated', 'public.golf_coachhelm_reserve_budget(uuid,date,numeric,numeric)', 'EXECUTE'), 'authenticated cannot reserve');
SELECT ok(has_function_privilege('service_role', 'public.golf_coachhelm_reserve_budget(uuid,date,numeric,numeric)', 'EXECUTE'), 'the service role may reserve');
SELECT ok(NOT has_function_privilege('anon', 'public.golf_coachhelm_adjust_budget(uuid,date,numeric,text,numeric,numeric)', 'EXECUTE'), 'anon cannot adjust');
SELECT ok(NOT has_function_privilege('authenticated', 'public.golf_coachhelm_adjust_budget(uuid,date,numeric,text,numeric,numeric)', 'EXECUTE'), 'authenticated cannot adjust');
SELECT ok(has_function_privilege('service_role', 'public.golf_coachhelm_adjust_budget(uuid,date,numeric,text,numeric,numeric)', 'EXECUTE'), 'the service role may adjust');

SET LOCAL session_replication_role = replica;

-- Coach A: a day that does not exist yet, then seeded by the first claim, then filled exactly, then refused.
SELECT is(
  (SELECT outcome FROM public.golf_coachhelm_reserve_budget('aaaaaaaa-0000-4000-8000-000000000001', DATE '2026-12-02', 0.05)),
  'missing',
  'a day with no row and no budget to seed it with reports missing, and writes nothing'
);
SELECT is(
  (SELECT outcome || ':' || spent::text FROM public.golf_coachhelm_reserve_budget('aaaaaaaa-0000-4000-8000-000000000001', DATE '2026-12-02', 0.05, 3)),
  'claimed:0.05',
  'the first claim seeds the day and holds the estimate'
);
SELECT is(
  (SELECT outcome || ':' || spent::text FROM public.golf_coachhelm_reserve_budget('aaaaaaaa-0000-4000-8000-000000000001', DATE '2026-12-02', 2.95)),
  'claimed:3.00',
  'a claim that fills the budget exactly is allowed'
);
SELECT is(
  (SELECT outcome || ':' || spent::text FROM public.golf_coachhelm_reserve_budget('aaaaaaaa-0000-4000-8000-000000000001', DATE '2026-12-02', 0.000001)),
  'exhausted:3.00',
  'one micro more is refused, and the day is left as it was'
);

-- Coach B: a switched-off budget refuses everything.
INSERT INTO public.golf_coachhelm_llm_budget (coach_id, date, spent_usd, budget_usd)
VALUES ('aaaaaaaa-0000-4000-8000-000000000002', DATE '2026-12-02', 0, 0);
SELECT is(
  (SELECT outcome FROM public.golf_coachhelm_reserve_budget('aaaaaaaa-0000-4000-8000-000000000002', DATE '2026-12-02', 0)),
  'exhausted',
  'a budget of zero refuses even a claim of nothing'
);

-- Coach C: exact arithmetic. A float would call 0.1 + 0.2 more than 0.3.
INSERT INTO public.golf_coachhelm_llm_budget (coach_id, date, spent_usd, budget_usd)
VALUES ('aaaaaaaa-0000-4000-8000-000000000003', DATE '2026-12-02', 0, 0.3);
DO $$
BEGIN
  PERFORM public.golf_coachhelm_reserve_budget('aaaaaaaa-0000-4000-8000-000000000003', DATE '2026-12-02', 0.1);
END $$;
SELECT is(
  (SELECT outcome FROM public.golf_coachhelm_reserve_budget('aaaaaaaa-0000-4000-8000-000000000003', DATE '2026-12-02', 0.2)),
  'claimed',
  '0.1 then 0.2 fits a budget of 0.3'
);

-- Adjust: give a claim back, never below zero, keep a task subtotal. (Each call is its own statement: a subquery in the
-- same statement would read the table as it was before the call.)
CREATE TEMP TABLE adj (n int, ok boolean);
DO $$
BEGIN
  INSERT INTO adj VALUES (1, public.golf_coachhelm_adjust_budget('aaaaaaaa-0000-4000-8000-000000000001', DATE '2026-12-02', -1.0, 'coach_chat', 0.02));
END $$;
SELECT is(
  (SELECT spent_usd FROM public.golf_coachhelm_llm_budget WHERE coach_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND date = DATE '2026-12-02'),
  2.00::numeric,
  'a settle that spent less than it claimed gives the difference back'
);
SELECT is(
  (SELECT task_class_usage ->> 'coach_chat' FROM public.golf_coachhelm_llm_budget WHERE coach_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND date = DATE '2026-12-02'),
  '0.02',
  'the task subtotal is written'
);
DO $$
BEGIN
  INSERT INTO adj VALUES (2, public.golf_coachhelm_adjust_budget('aaaaaaaa-0000-4000-8000-000000000001', DATE '2026-12-02', 0.01, 'coach_chat', 0.01));
END $$;
SELECT is(
  (SELECT (task_class_usage ->> 'coach_chat')::numeric FROM public.golf_coachhelm_llm_budget WHERE coach_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND date = DATE '2026-12-02'),
  0.03::numeric,
  'the task subtotal accumulates'
);
DO $$
BEGIN
  INSERT INTO adj VALUES (3, public.golf_coachhelm_adjust_budget('aaaaaaaa-0000-4000-8000-000000000001', DATE '2026-12-02', -100, 'coach_chat', 0));
END $$;
SELECT is(
  (SELECT spent_usd FROM public.golf_coachhelm_llm_budget WHERE coach_id = 'aaaaaaaa-0000-4000-8000-000000000001' AND date = DATE '2026-12-02'),
  0::numeric,
  'spend never goes below zero'
);
SELECT is(
  (SELECT public.golf_coachhelm_adjust_budget('aaaaaaaa-0000-4000-8000-000000000004', DATE '2026-12-02', 0.1, 'coach_chat', 0.1)),
  false,
  'a day with no row and no budget to seed it with is reported, not written'
);
DO $$
BEGIN
  INSERT INTO adj VALUES (4, public.golf_coachhelm_adjust_budget('aaaaaaaa-0000-4000-8000-000000000004', DATE '2026-12-02', 0.1, 'coach_chat', 0.1, 3));
END $$;
SELECT is(
  (SELECT spent_usd::text || '/' || budget_usd::text FROM public.golf_coachhelm_llm_budget WHERE coach_id = 'aaaaaaaa-0000-4000-8000-000000000004' AND date = DATE '2026-12-02'),
  '0.1/3',
  'given the budget, it seeds the day with the spend'
);

SELECT * FROM finish();
ROLLBACK;
