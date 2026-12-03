-- Practice F6, scheduled publish (20261201100000): only a team's coaches set or cancel a plan's publish time, the cron's publish
-- runs only as service_role and publishes as the coach who set the time, each schedule fires once, and any publish clears it.
BEGIN;
\ir _helpers.sql
SELECT plan(40);

-- Fixture: Team X with head coach H, assistant A and players P1, P2. Team Y with head coach U.
DO $$
DECLARE
  u_h uuid := '00000000-0000-0000-0000-000000e19101'; u_a uuid := '00000000-0000-0000-0000-000000e19102';
  u_u uuid := '00000000-0000-0000-0000-000000e19103'; u_p1 uuid := '00000000-0000-0000-0000-000000e19104';
  u_p2 uuid := '00000000-0000-0000-0000-000000e19105';
  c_h uuid := '00000000-0000-0000-0000-000000e19201'; c_a uuid := '00000000-0000-0000-0000-000000e19202';
  c_u uuid := '00000000-0000-0000-0000-000000e19203';
  p_1 uuid := '00000000-0000-0000-0000-000000e19301'; p_2 uuid := '00000000-0000-0000-0000-000000e19302';
  o_1 uuid := '00000000-0000-0000-0000-000000e19401';
  t_x uuid := '00000000-0000-0000-0000-000000e19411'; t_y uuid := '00000000-0000-0000-0000-000000e19412';
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    (u_h, 'sched-h@helm.test', 'authenticated'), (u_a, 'sched-a@helm.test', 'authenticated'),
    (u_u, 'sched-u@helm.test', 'authenticated'), (u_p1, 'sched-p1@helm.test', 'authenticated'),
    (u_p2, 'sched-p2@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email, role) VALUES
    (u_h, 'sched-h@helm.test', 'coach'), (u_a, 'sched-a@helm.test', 'coach'), (u_u, 'sched-u@helm.test', 'coach'),
    (u_p1, 'sched-p1@helm.test', 'player'), (u_p2, 'sched-p2@helm.test', 'player')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, type) VALUES (o_1, 'pgtap-sched-org', 'college') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES (c_h, u_h, o_1), (c_a, u_a, o_1), (c_u, u_u, o_1)
    ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_players (id, user_id) VALUES (p_1, u_p1), (p_2, u_p2) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_teams (id, name, join_code, organization_id, gender) VALUES
    (t_x, 'pgtap-sched-X', 'PGSCX1', o_1, 'mens'), (t_y, 'pgtap-sched-Y', 'PGSCY1', o_1, 'womens')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_coach_staff (team_id, coach_id, role, is_primary) VALUES
    (t_x, c_h, 'head_coach', true), (t_x, c_a, 'assistant_coach', false), (t_y, c_u, 'head_coach', true)
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_members (team_id, player_id, status) VALUES (t_x, p_1, 'active'), (t_x, p_2, 'active')
    ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_events (id, team_id, created_by, title, event_type, location, start_time, end_time, all_day) VALUES
    ('00000000-0000-0000-0000-000000e19501', t_x, c_h, 'Wednesday practice', 'practice', 'Range',
      now() + interval '2 days', now() + interval '2 days 2 hours', false);
END;
$$;

CREATE TEMP TABLE fx (k text PRIMARY KEY, j jsonb NOT NULL);
GRANT SELECT ON fx TO authenticated, anon, service_role;
INSERT INTO fx (k, j) VALUES
('ok', '{"v":2,"focus":"","notes":"","place":"","arrivalBufferMin":15,"bring":[],
  "players":["00000000-0000-0000-0000-000000e19301","00000000-0000-0000-0000-000000e19302"],"groups":[],
  "variants":{"main":{"blocks":[{"id":"b1","kind":"team","title":"Putting","len":30,"coach":null,"note":"","place":"Green","drill":null}]},"rain":null}}'),
('ok2', '{"v":2,"focus":"","notes":"","place":"","arrivalBufferMin":15,"bring":[],
  "players":["00000000-0000-0000-0000-000000e19301","00000000-0000-0000-0000-000000e19302"],"groups":[],
  "variants":{"main":{"blocks":[{"id":"b1","kind":"team","title":"Putting","len":45,"coach":null,"note":"","place":"Green","drill":null}]},"rain":null}}');

-- The head coach makes the plan (version 1).
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19101","role":"authenticated"}';
SELECT lives_ok($$SELECT public.golf_practice_plan_save('00000000-0000-0000-0000-000000e19501', NULL, NULL, NULL, 'blocks', (SELECT j FROM fx WHERE k = 'ok'))$$,
  'the head coach makes the plan');
RESET role;
UPDATE public.golf_practice_plans SET id = '00000000-0000-0000-0000-000000e19701'
  WHERE event_id = '00000000-0000-0000-0000-000000e19501';

-- 1. Who may set it -------------------------------------------------------------------------------
SELECT ok(NOT has_function_privilege('anon', 'public.golf_practice_plan_set_publish_at(uuid, timestamptz)', 'EXECUTE'),
  'anon cannot set a publish time');
SELECT ok(NOT has_function_privilege('authenticated', 'public.golf_practice_plan_publish_scheduled(uuid, integer, jsonb, boolean)', 'EXECUTE'),
  'a signed-in user cannot run the scheduled publish (it publishes as another coach)');
SELECT ok(NOT has_function_privilege('authenticated', 'public.golf_practice_plan_clear_publish_at(uuid, timestamptz)', 'EXECUTE'),
  'a signed-in user cannot run the cron''s clear');
SELECT ok(has_function_privilege('service_role', 'public.golf_practice_plan_publish_scheduled(uuid, integer, jsonb, boolean)', 'EXECUTE'),
  'service_role runs the scheduled publish');

SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19101","role":"authenticated"}';
SELECT lives_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '1 day')$$,
  'the head coach sets a publish time');
SELECT is((SELECT publish_at_set_by FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'),
  '00000000-0000-0000-0000-000000e19101'::uuid, 'the coach who set it is recorded');
SELECT is((SELECT version FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'), 1,
  'setting a time does not bump the version, so the builder''s next save is not stale');
SELECT throws_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() - interval '1 minute')$$,
  'P0001', 'practice_plan_schedule_past', 'a time in the past is refused');
SELECT throws_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '2 days')$$,
  'P0001', 'practice_plan_schedule_late', 'a time at the practice''s start is refused');
SELECT throws_ok($$UPDATE public.golf_practice_plans SET publish_at = now() + interval '1 day',
  publish_at_set_by = '00000000-0000-0000-0000-000000e19101' WHERE id = '00000000-0000-0000-0000-000000e19701'$$,
  '42501', NULL, 'a coach cannot write the column directly');

SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19102","role":"authenticated"}';
SELECT lives_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '1 day 1 hour')$$,
  'an assistant coach of the team changes it');
SELECT is((SELECT publish_at_set_by FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'),
  '00000000-0000-0000-0000-000000e19102'::uuid, 'the change records the assistant as the setter');

SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19104","role":"authenticated"}';
SELECT throws_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '1 day')$$,
  '42501', 'practice_plan_forbidden', 'a player of the team cannot set it');
SELECT throws_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', NULL)$$,
  '42501', 'practice_plan_forbidden', 'a player of the team cannot cancel it');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19103","role":"authenticated"}';
SELECT throws_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '1 day')$$,
  '42501', 'practice_plan_forbidden', 'another team''s coach cannot set it');

SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19101","role":"authenticated"}';
SELECT lives_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', NULL)$$,
  'a coach cancels it');
SELECT ok((SELECT publish_at IS NULL AND publish_at_set_by IS NULL FROM public.golf_practice_plans
  WHERE id = '00000000-0000-0000-0000-000000e19701'), 'a cancel clears the time and the setter');
RESET role;

-- 2. The cron's publish ---------------------------------------------------------------------------
SET LOCAL role TO service_role;
SET LOCAL request.jwt.claims TO '{"role":"service_role"}';
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701', 1, '[]', true)$$,
  'P0001', 'practice_plan_not_due', 'a plan with no schedule is not published');
RESET role;
-- Due a minute ago (now() is the transaction's start, so the setter function can't make a due time itself).
UPDATE public.golf_practice_plans SET publish_at = now() - interval '1 minute',
  publish_at_set_by = '00000000-0000-0000-0000-000000e19102' WHERE id = '00000000-0000-0000-0000-000000e19701';
SET LOCAL role TO service_role;
SET LOCAL request.jwt.claims TO '{"role":"service_role"}';
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701', 9, '[]', true)$$,
  'P0001', 'practice_plan_stale', 'a plan saved since the cron read it waits for the next tick');
SELECT ok((SELECT publish_at IS NOT NULL FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'),
  'a stale run leaves the schedule in place');
SELECT is((SELECT published_version FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701', 1, '[]', true)), 1,
  'a due plan is published');
SELECT is((SELECT published_by FROM public.golf_practice_plan_versions WHERE plan_id = '00000000-0000-0000-0000-000000e19701' AND version = 1),
  '00000000-0000-0000-0000-000000e19102'::uuid, 'the version records the coach who set the time as its publisher (R19)');
SELECT ok((SELECT publish_at IS NULL AND publish_at_set_by IS NULL FROM public.golf_practice_plans
  WHERE id = '00000000-0000-0000-0000-000000e19701'), 'publishing clears the schedule');
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701', 2, '[]', true)$$,
  'P0001', 'practice_plan_not_due', 'a second run does not publish it again');
RESET role;

-- 3. A published plan, then a manual publish first -------------------------------------------------
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19101","role":"authenticated"}';
SELECT throws_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '1 day')$$,
  'P0001', 'practice_plan_schedule_nothing', 'a published plan with no edits has nothing to schedule');
SELECT lives_ok($$SELECT public.golf_practice_plan_save(NULL, '00000000-0000-0000-0000-000000e19701', 2, NULL, 'blocks', (SELECT j FROM fx WHERE k = 'ok2'))$$,
  'the coach edits the published plan');
SELECT lives_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '1 day')$$,
  'a published plan with edits can be scheduled');
SELECT is((SELECT published_version FROM public.golf_practice_plan_publish('00000000-0000-0000-0000-000000e19701', 3, '[]', true)), 2,
  'the coach publishes by hand first');
SELECT ok((SELECT publish_at IS NULL FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'),
  'a manual publish clears the schedule');
RESET role;

-- 4. The cron's clear tells the coach once, and a setter who left the team publishes nothing ---------
UPDATE public.golf_practice_plans SET publish_at = '2026-01-01T00:00:00Z',
  publish_at_set_by = '00000000-0000-0000-0000-000000e19102' WHERE id = '00000000-0000-0000-0000-000000e19701';
SET LOCAL role TO service_role;
SET LOCAL request.jwt.claims TO '{"role":"service_role"}';
SELECT is(public.golf_practice_plan_clear_publish_at('00000000-0000-0000-0000-000000e19701', '2026-01-01T00:00:00Z'),
  '00000000-0000-0000-0000-000000e19102'::uuid, 'the first clear returns the coach to tell');
SELECT is(public.golf_practice_plan_clear_publish_at('00000000-0000-0000-0000-000000e19701', '2026-01-01T00:00:00Z'),
  NULL::uuid, 'a second clear returns nobody, so the coach is told once');
RESET role;
DELETE FROM public.golf_team_coach_staff WHERE coach_id = '00000000-0000-0000-0000-000000e19202';
UPDATE public.golf_practice_plans SET publish_at = now() - interval '1 minute',
  publish_at_set_by = '00000000-0000-0000-0000-000000e19102' WHERE id = '00000000-0000-0000-0000-000000e19701';
SET LOCAL role TO service_role;
SET LOCAL request.jwt.claims TO '{"role":"service_role"}';
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701',
  (SELECT version FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'), '[]', true)$$,
  '42501', 'practice_plan_forbidden', 'a schedule set by a coach who has left the team publishes nothing');
RESET role;

-- 5. Take-down clears the schedule, and a called-off or started practice is never published (migration review 2 Dec) -----
-- The cron's publish set request.jwt.claim.sub for the rest of this transaction (in production each tick is its own); clear it so
--   auth.uid() reads the claims set below.
SELECT set_config('request.jwt.claim.sub', '', true);
UPDATE public.golf_practice_plans SET publish_at = now() + interval '1 day',
  publish_at_set_by = '00000000-0000-0000-0000-000000e19101' WHERE id = '00000000-0000-0000-0000-000000e19701';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19101","role":"authenticated"}';
SELECT lives_ok($$SELECT * FROM public.golf_practice_plan_take_down('00000000-0000-0000-0000-000000e19701',
  (SELECT version FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'))$$,
  'the coach takes the scheduled plan down');
RESET role;
SELECT ok((SELECT publish_at IS NULL AND publish_at_set_by IS NULL FROM public.golf_practice_plans
  WHERE id = '00000000-0000-0000-0000-000000e19701'), 'taking a plan down clears its schedule');
SET LOCAL role TO service_role;
SET LOCAL request.jwt.claims TO '{"role":"service_role"}';
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701',
  (SELECT version FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'), '[]', true)$$,
  'P0001', 'practice_plan_not_due', 'the cron finds nothing to publish after a take-down');
RESET role;
SELECT ok(NOT EXISTS (SELECT 1 FROM public.golf_practice_plan_versions WHERE plan_id = '00000000-0000-0000-0000-000000e19701' AND is_live),
  'nothing is live again after the take-down, so no player is told twice');

UPDATE public.golf_events SET cancelled_at = now() WHERE id = '00000000-0000-0000-0000-000000e19501';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19101","role":"authenticated"}';
SELECT throws_ok($$SELECT public.golf_practice_plan_set_publish_at('00000000-0000-0000-0000-000000e19701', now() + interval '1 day')$$,
  'P0001', 'practice_plan_event_cancelled', 'a practice called off by cancelled_at alone cannot be scheduled');
RESET role;
UPDATE public.golf_practice_plans SET publish_at = now() - interval '1 minute',
  publish_at_set_by = '00000000-0000-0000-0000-000000e19101' WHERE id = '00000000-0000-0000-0000-000000e19701';
SET LOCAL role TO service_role;
SET LOCAL request.jwt.claims TO '{"role":"service_role"}';
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701',
  (SELECT version FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'), '[]', true)$$,
  'P0001', 'practice_plan_event_cancelled', 'the cron does not publish a plan whose practice was called off since');
RESET role;
UPDATE public.golf_events SET cancelled_at = NULL, start_time = now() - interval '1 hour', end_time = now() + interval '1 hour'
  WHERE id = '00000000-0000-0000-0000-000000e19501';
SET LOCAL role TO service_role;
SET LOCAL request.jwt.claims TO '{"role":"service_role"}';
SELECT throws_ok($$SELECT * FROM public.golf_practice_plan_publish_scheduled('00000000-0000-0000-0000-000000e19701',
  (SELECT version FROM public.golf_practice_plans WHERE id = '00000000-0000-0000-0000-000000e19701'), '[]', true)$$,
  'P0001', 'practice_plan_schedule_late', 'the cron does not publish a plan whose practice has already started');
RESET role;

SELECT * FROM finish();
ROLLBACK;
