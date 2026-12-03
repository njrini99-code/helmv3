-- Practice F3 (20261201100500): own-work completion. A player marks only their own line, only in
-- the live version, only while the practice stands; coaches of the team read every mark, nobody
-- else reads another player's; no direct write reaches the table.
BEGIN;
\ir _helpers.sql
SELECT plan(17);

-- Fixture ----------------------------------------------------------------------------------------
-- Team X: coach H, players P1 and P2. Team Y: coach U, player Q.
-- Plan A (practice E1): version 1 not live (line P1/b9), version 2 live (lines P1/b2, P2/b3).
-- Plan B (practice E2, cancelled): version 1 live (line P1/b2).
-- Plan C (practice E3, taken down): version 1 not live (line P1/b2).
DO $$
DECLARE
  u_h uuid := '00000000-0000-0000-0000-000000e19101'; u_u uuid := '00000000-0000-0000-0000-000000e19102';
  u_p1 uuid := '00000000-0000-0000-0000-000000e19103'; u_p2 uuid := '00000000-0000-0000-0000-000000e19104';
  u_q uuid := '00000000-0000-0000-0000-000000e19105';
  c_h uuid := '00000000-0000-0000-0000-000000e19201'; c_u uuid := '00000000-0000-0000-0000-000000e19202';
  p_1 uuid := '00000000-0000-0000-0000-000000e19301'; p_2 uuid := '00000000-0000-0000-0000-000000e19302';
  p_q uuid := '00000000-0000-0000-0000-000000e19303';
  o_1 uuid := '00000000-0000-0000-0000-000000e19401';
  t_x uuid := '00000000-0000-0000-0000-000000e19411'; t_y uuid := '00000000-0000-0000-0000-000000e19412';
  e_1 uuid := '00000000-0000-0000-0000-000000e19501'; e_2 uuid := '00000000-0000-0000-0000-000000e19502';
  e_3 uuid := '00000000-0000-0000-0000-000000e19503';
  pl_a uuid := '00000000-0000-0000-0000-000000e19701'; pl_b uuid := '00000000-0000-0000-0000-000000e19702';
  pl_c uuid := '00000000-0000-0000-0000-000000e19703';
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    (u_h, 'done-h@helm.test', 'authenticated'), (u_u, 'done-u@helm.test', 'authenticated'),
    (u_p1, 'done-p1@helm.test', 'authenticated'), (u_p2, 'done-p2@helm.test', 'authenticated'),
    (u_q, 'done-q@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email, role) VALUES
    (u_h, 'done-h@helm.test', 'coach'), (u_u, 'done-u@helm.test', 'coach'),
    (u_p1, 'done-p1@helm.test', 'player'), (u_p2, 'done-p2@helm.test', 'player'), (u_q, 'done-q@helm.test', 'player')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, type) VALUES (o_1, 'pgtap-done-org', 'college') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES (c_h, u_h, o_1), (c_u, u_u, o_1) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_players (id, user_id) VALUES (p_1, u_p1), (p_2, u_p2), (p_q, u_q) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_teams (id, name, join_code, organization_id, gender) VALUES
    (t_x, 'pgtap-done-X', 'PGDNX1', o_1, 'mens'), (t_y, 'pgtap-done-Y', 'PGDNY1', o_1, 'womens')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_coach_staff (team_id, coach_id, role, is_primary) VALUES
    (t_x, c_h, 'head_coach', true), (t_y, c_u, 'head_coach', true) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_members (team_id, player_id, status) VALUES
    (t_x, p_1, 'active'), (t_x, p_2, 'active'), (t_y, p_q, 'active') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_events (id, team_id, created_by, title, event_type, start_time, end_time, all_day) VALUES
    (e_1, t_x, c_h, 'Practice', 'practice', now() - interval '2 hours', now() - interval '1 hour', false),
    (e_2, t_x, c_h, 'Practice', 'practice', now() + interval '1 day', now() + interval '1 day 2 hours', false),
    (e_3, t_x, c_h, 'Practice', 'practice', now() + interval '2 days', now() + interval '2 days 2 hours', false);
  UPDATE public.golf_events SET status = 'cancelled', cancelled_at = now() WHERE id = e_2;
  INSERT INTO public.golf_practice_plans (id, team_id, kind, event_id, title, body, created_by) VALUES
    (pl_a, t_x, 'event', e_1, 'Plan A', '{}', u_h), (pl_b, t_x, 'event', e_2, 'Plan B', '{}', u_h),
    (pl_c, t_x, 'event', e_3, 'Plan C', '{}', u_h);
  INSERT INTO public.golf_practice_plan_versions (plan_id, team_id, kind, event_id, version, title, body, is_live, published_by) VALUES
    (pl_a, t_x, 'event', e_1, 1, 'Plan A', '{}', false, u_h), (pl_a, t_x, 'event', e_1, 2, 'Plan A', '{}', true, u_h),
    (pl_b, t_x, 'event', e_2, 1, 'Plan B', '{}', true, u_h), (pl_c, t_x, 'event', e_3, 1, 'Plan C', '{}', false, u_h);
  INSERT INTO public.golf_practice_plan_lines (plan_id, version, team_id, player_id, block_id, line) VALUES
    (pl_a, 1, t_x, p_1, 'b9', 'Old line'), (pl_a, 2, t_x, p_1, 'b2', 'Wedges 50 to 90'),
    (pl_a, 2, t_x, p_2, 'b3', 'Lag putts'), (pl_b, 1, t_x, p_1, 'b2', 'Wedges'), (pl_c, 1, t_x, p_1, 'b2', 'Wedges');
END;
$$;

SET LOCAL role TO authenticated;

-- 1. The player marks their own line in the live version -----------------------------------------
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19103","role":"authenticated"}';
SELECT isnt(public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19701', 'b2', true), NULL,
  'a player marks their own own-work line done in the live version');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_line_done WHERE plan_id = '00000000-0000-0000-0000-000000e19701'), 1,
  'the player reads their own mark');
SELECT is((SELECT version FROM public.golf_practice_plan_line_done WHERE plan_id = '00000000-0000-0000-0000-000000e19701'), 2,
  'the mark records the live version it was made on');
SELECT throws_ok($$SELECT public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19701', 'b3', true)$$,
  '42501', 'practice_plan_forbidden', 'a player cannot mark a teammate''s line');
SELECT throws_ok($$SELECT public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19701', 'b9', true)$$,
  '42501', 'practice_plan_forbidden', 'a line only in a version that is no longer live cannot be marked');
SELECT throws_ok($$SELECT public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19702', 'b2', true)$$,
  '42501', 'practice_plan_forbidden', 'a plan whose practice was cancelled cannot be marked');
SELECT throws_ok($$SELECT public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19703', 'b2', true)$$,
  '42501', 'practice_plan_forbidden', 'a plan that was taken down (no live version) cannot be marked');
SELECT throws_ok($$INSERT INTO public.golf_practice_plan_line_done (plan_id, player_id, team_id, block_id, version)
  VALUES ('00000000-0000-0000-0000-000000e19701', '00000000-0000-0000-0000-000000e19301', '00000000-0000-0000-0000-000000e19411', 'b7', 2)$$,
  '42501', NULL, 'a player cannot write the table directly');

-- 2. Who reads the marks -------------------------------------------------------------------------
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19104","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_line_done), 0, 'a teammate reads none of another player''s marks');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19105","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_line_done), 0, 'a player on another team reads none');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19101","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_line_done), 1, 'a coach of the team reads every mark');
SELECT throws_ok($$SELECT public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19701', 'b2', false)$$,
  '42501', 'practice_plan_forbidden', 'a coach cannot mark or unmark a player''s work');
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19102","role":"authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_line_done), 0, 'another team''s coach reads none');

-- 3. Marking again keeps the first time; unmarking removes it --------------------------------------
SET LOCAL request.jwt.claims TO '{"sub":"00000000-0000-0000-0000-000000e19103","role":"authenticated"}';
SELECT is(public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19701', 'b2', true),
  (SELECT done_at FROM public.golf_practice_plan_line_done WHERE plan_id = '00000000-0000-0000-0000-000000e19701'),
  'marking a done line again keeps when it was first done');
SELECT is(public.golf_practice_line_done_set('00000000-0000-0000-0000-000000e19701', 'b2', false), NULL,
  'a player marks their line not done again');
SELECT is((SELECT count(*)::int FROM public.golf_practice_plan_line_done), 0, 'unmarking removes the mark');

-- 4. Grants ----------------------------------------------------------------------------------------
RESET role;
SELECT ok(NOT has_function_privilege('anon', 'public.golf_practice_line_done_set(uuid, text, boolean)', 'EXECUTE')
  AND NOT has_table_privilege('authenticated', 'public.golf_practice_plan_line_done', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.golf_practice_plan_line_done', 'DELETE'),
  'anon cannot call the function; authenticated has no direct write on the table');

SELECT * FROM finish();
ROLLBACK;
