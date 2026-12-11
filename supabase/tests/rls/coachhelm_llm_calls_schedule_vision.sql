-- pgTAP contract for 20261211090000_coachhelm_llm_calls_schedule_vision.sql (the Classes schedule import's vision call
-- gets its own key in the model-call ledger). HELD: the migration is written and not applied.
--
-- Proves: the task CHECK is there and validated; it takes 'schedule_vision' and still takes the six earlier keys; it still
-- refuses anything else; RLS is still on; a schedule_vision row (coach_id null, player_id set, as the import writes it)
-- is read by no signed-in coach.
-- WRITTEN, NOT RUN where it was authored: run with npm run test:rls before applying.
--
-- Ids use the 0000...0d1xxx range.

BEGIN;
\ir _helpers.sql

SELECT plan(6);

SELECT ok(
  (SELECT convalidated FROM pg_constraint
   WHERE conrelid = 'public.golf_coachhelm_llm_calls'::regclass AND conname = 'golf_coachhelm_llm_calls_task_check'),
  'the task CHECK exists and is validated'
);
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.golf_coachhelm_llm_calls'::regclass),
  'RLS is still enabled on golf_coachhelm_llm_calls'
);

DO $$
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    ('00000000-0000-0000-0000-0000000d1a01', 'd1-coach-a@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email, role) VALUES
    ('00000000-0000-0000-0000-0000000d1a01', 'd1-coach-a@helm.test', 'coach')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_coaches (id, user_id, full_name) VALUES
    ('00000000-0000-0000-0000-0000000d1a02', '00000000-0000-0000-0000-0000000d1a01', 'D1 Coach A')
  ON CONFLICT DO NOTHING;
END
$$;

-- The new key, as the table owner (the import writes with the service role), shaped as recordVisionSpend writes it.
SELECT lives_ok(
  $$INSERT INTO public.golf_coachhelm_llm_calls
      (id, task, coach_id, player_id, prompt_hash, model_id, prompt_tokens, completion_tokens, cost_usd, verified,
       fallback_to_template)
    VALUES ('00000000-0000-0000-0000-0000000d1d01', 'schedule_vision', NULL, NULL,
            'schedule-image', 'anthropic/claude-sonnet-5', 4000, 600, 0.02, false, false)$$,
  'a schedule_vision row is accepted'
);

-- The six earlier keys are still accepted.
SELECT lives_ok(
  $$INSERT INTO public.golf_coachhelm_llm_calls
      (task, coach_id, prompt_hash, model_id, prompt_tokens, completion_tokens, cost_usd, verified)
    SELECT t, '00000000-0000-0000-0000-0000000d1a02', 'd1-' || t, 'm', 1, 1, 0, true
    FROM unnest(ARRAY['round_review', 'hero_narrative', 'coach_chat', 'round_review_narrative', 'player_chat',
                      'chat_suggestions']) AS t$$,
  'the six earlier keys are still accepted'
);

-- Anything else is still refused.
SELECT throws_ok(
  $$INSERT INTO public.golf_coachhelm_llm_calls
      (task, coach_id, prompt_hash, model_id, prompt_tokens, completion_tokens, cost_usd, verified)
    VALUES ('schedule_other', '00000000-0000-0000-0000-0000000d1a02', 'd1-other', 'm', 1, 1, 0, true)$$,
  '23514',
  NULL,
  'a task that is not listed is refused'
);

-- A signed-in coach does not read the import's row (it carries no coach_id).
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000d1a01", "role": "authenticated"}';
SELECT is(
  (SELECT count(*)::int FROM public.golf_coachhelm_llm_calls WHERE id = '00000000-0000-0000-0000-0000000d1d01'),
  0,
  'a signed-in coach does not read a schedule_vision row'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
