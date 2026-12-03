-- pgTAP contract for held 20261202140000_golf_teammate_reads_narrow.sql (owner decision Q6, 2026-12-02): a teammate
-- gets score and rank only from another player's rounds.
--
-- Fixture: team X (coach H) with P (active, the round's owner), M (active teammate) and I (inactive member); team Y
-- (coach R) with Q. Qualifier QX on team X. Rounds: P's completed QX round (with a hole, a shot and a stats-cache row),
-- M's completed QX round, P's in-progress QX round and P's completed QX test round (neither is on the board).
-- Ids use the 0000...0e9xxx range.
BEGIN;
\ir _helpers.sql

SELECT plan(37);

DO $$
DECLARE
  o_1 uuid := '00000000-0000-0000-0000-0000000e9001';
  u_h uuid := '00000000-0000-0000-0000-0000000e9101'; u_r uuid := '00000000-0000-0000-0000-0000000e9102';
  u_p uuid := '00000000-0000-0000-0000-0000000e9103'; u_m uuid := '00000000-0000-0000-0000-0000000e9104';
  u_i uuid := '00000000-0000-0000-0000-0000000e9105'; u_q uuid := '00000000-0000-0000-0000-0000000e9106';
  c_h uuid := '00000000-0000-0000-0000-0000000e9201'; c_r uuid := '00000000-0000-0000-0000-0000000e9202';
  p_p uuid := '00000000-0000-0000-0000-0000000e9301'; p_m uuid := '00000000-0000-0000-0000-0000000e9302';
  p_i uuid := '00000000-0000-0000-0000-0000000e9303'; p_q uuid := '00000000-0000-0000-0000-0000000e9304';
  t_x uuid := '00000000-0000-0000-0000-0000000e9401'; t_y uuid := '00000000-0000-0000-0000-0000000e9402';
  q_x uuid := '00000000-0000-0000-0000-0000000e9501';
  r_p uuid := '00000000-0000-0000-0000-0000000e9601'; r_m uuid := '00000000-0000-0000-0000-0000000e9602';
  r_open uuid := '00000000-0000-0000-0000-0000000e9603'; r_test uuid := '00000000-0000-0000-0000-0000000e9604';
  h_p uuid := '00000000-0000-0000-0000-0000000e9701';
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    (u_h, 'q6-h@helm.test', 'authenticated'), (u_r, 'q6-r@helm.test', 'authenticated'),
    (u_p, 'q6-p@helm.test', 'authenticated'), (u_m, 'q6-m@helm.test', 'authenticated'),
    (u_i, 'q6-i@helm.test', 'authenticated'), (u_q, 'q6-q@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email, role) VALUES
    (u_h, 'q6-h@helm.test', 'coach'), (u_r, 'q6-r@helm.test', 'coach'), (u_p, 'q6-p@helm.test', 'player'),
    (u_m, 'q6-m@helm.test', 'player'), (u_i, 'q6-i@helm.test', 'player'), (u_q, 'q6-q@helm.test', 'player')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, type) VALUES (o_1, 'pgtap-q6-org', 'college') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES (c_h, u_h, o_1), (c_r, u_r, o_1) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_players (id, user_id, first_name, last_name) VALUES
    (p_p, u_p, 'Pia', 'Owner'), (p_m, u_m, 'Max', 'Mate'), (p_i, u_i, 'Ivy', 'Inactive'), (p_q, u_q, 'Quinn', 'Other')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_teams (id, name, join_code, organization_id, gender) VALUES
    (t_x, 'pgtap-q6-X', 'PGQ6X1', o_1, 'mens'), (t_y, 'pgtap-q6-Y', 'PGQ6Y1', o_1, 'womens')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_coach_staff (team_id, coach_id, role, is_primary) VALUES
    (t_x, c_h, 'head_coach', true), (t_y, c_r, 'head_coach', true) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_members (team_id, player_id, status) VALUES
    (t_x, p_p, 'active'), (t_x, p_m, 'active'), (t_x, p_i, 'inactive'), (t_y, p_q, 'active') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_qualifiers (id, team_id, name, start_date, num_rounds, selection_state) VALUES
    (q_x, t_x, 'pgtap q6 qualifier', CURRENT_DATE, 3, 'scoring');

  -- Seeded in progress (the totals trigger needs holes first), then marked completed.
  INSERT INTO public.golf_rounds (id, player_id, team_id, round_date, status, round_type, qualifier_id, qualifier_round_number, course_name, notes, is_test) VALUES
    (r_p,    p_p, t_x, CURRENT_DATE, 'in_progress', 'qualifier', q_x, 1, 'pgtap-q6 Finley', 'private note', false),
    (r_m,    p_m, t_x, CURRENT_DATE, 'in_progress', 'qualifier', q_x, 1, 'pgtap-q6 Finley', NULL, false),
    (r_open, p_p, t_x, CURRENT_DATE, 'in_progress', 'qualifier', q_x, 2, 'pgtap-q6 Finley', NULL, false),
    (r_test, p_p, t_x, CURRENT_DATE, 'in_progress', 'qualifier', q_x, 3, 'pgtap-q6 Finley', NULL, true)
  ON CONFLICT DO NOTHING;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', u_p::text, 'role', 'authenticated')::text, true);
  INSERT INTO public.golf_holes (id, round_id, hole_number, par, score) VALUES (h_p, r_p, 1, 4, 5) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type) VALUES
    ('00000000-0000-0000-0000-0000000e9801', r_p, h_p, 1, 1, 'putting') ON CONFLICT DO NOTHING;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u_m::text, 'role', 'authenticated')::text, true);
  INSERT INTO public.golf_holes (round_id, hole_number, par, score) VALUES (r_m, 1, 4, 4) ON CONFLICT DO NOTHING;
  PERFORM set_config('request.jwt.claims', '', true);

  PERFORM set_config('helm.golf_lifecycle_write', 'atomic', true);
  UPDATE public.golf_rounds SET status = 'completed', total_score = 72, score_to_par = 0, holes_played = 18 WHERE id IN (r_p, r_test);
  UPDATE public.golf_rounds SET status = 'completed', total_score = 75, score_to_par = 3, holes_played = 18 WHERE id = r_m;
  PERFORM set_config('helm.golf_lifecycle_write', '', true);

  INSERT INTO public.golf_player_stats_cache (player_id, rounds_played, scoring_average, gir_percentage)
  VALUES (p_p, 1, 72, 50) ON CONFLICT (player_id) DO UPDATE SET rounds_played = 1;
END $$;

CREATE FUNCTION pg_temp.as_user(p_uid text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
END $$;

-- ============================================================================
-- Catalog
-- ============================================================================
SELECT is(
  (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname IN ('golf_qualifier_board_rounds', 'golf_teammate_round_totals')
     AND p.prosecdef AND p.proconfig @> ARRAY['search_path=""']),
  2, 'both readers are SECURITY DEFINER with an empty search_path');
SELECT ok(
  has_function_privilege('authenticated', 'public.golf_qualifier_board_rounds(uuid[])', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.golf_teammate_round_totals(uuid[])', 'EXECUTE'),
  'authenticated can call both readers');
SELECT ok(
  NOT has_function_privilege('anon', 'public.golf_qualifier_board_rounds(uuid[])', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.golf_teammate_round_totals(uuid[])', 'EXECUTE'),
  'anon can call neither reader');
SELECT is(
  (SELECT array_agg(a ORDER BY o) FROM pg_proc p, unnest(p.proargnames, p.proargmodes::text[]) WITH ORDINALITY AS x(a, m, o)
   WHERE p.oid = 'public.golf_qualifier_board_rounds(uuid[])'::regprocedure AND m = 't'),
  ARRAY['id', 'qualifier_id', 'player_id', 'qualifier_round_number', 'total_score', 'score_to_par', 'round_date',
        'course_name', 'holes_played', 'status', 'created_at']::text[],
  'the board reader returns the board''s columns and nothing else');
SELECT is(
  (SELECT array_agg(a ORDER BY o) FROM pg_proc p, unnest(p.proargnames, p.proargmodes::text[]) WITH ORDINALITY AS x(a, m, o)
   WHERE p.oid = 'public.golf_teammate_round_totals(uuid[])'::regprocedure AND m = 't'),
  ARRAY['id', 'player_id', 'status', 'total_score']::text[],
  'the totals reader returns id, player, status and total only');
SELECT is(
  (SELECT count(*)::int FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'golf_player_stats_cache' AND policyname = 'Players can view teammates stats cache'),
  0, 'the teammate policy on golf_player_stats_cache is gone');

-- ============================================================================
-- A teammate (M) and another player's (P's) rows
-- ============================================================================
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000e9104');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000e9601'), 0,
  'a teammate reads no row of another player''s round');
SELECT is((SELECT count(*)::int FROM public.golf_holes WHERE round_id = '00000000-0000-0000-0000-0000000e9601'), 0,
  'a teammate reads none of its holes');
SELECT is((SELECT count(*)::int FROM public.golf_shots WHERE round_id = '00000000-0000-0000-0000-0000000e9601'), 0,
  'a teammate reads none of its shots');
SELECT is((SELECT count(*)::int FROM public.golf_player_stats_cache WHERE player_id = '00000000-0000-0000-0000-0000000e9301'), 0,
  'a teammate reads no stats-cache row of another player');
SELECT throws_ok(
  $$SELECT * FROM public.get_player_stats_summary('00000000-0000-0000-0000-0000000e9301')$$,
  '42501', NULL, 'get_player_stats_summary refuses a teammate');
SELECT is(
  (SELECT string_agg(player_id::text || ':' || total_score || ':' || score_to_par, ',' ORDER BY player_id)
   FROM public.golf_qualifier_board_rounds(ARRAY['00000000-0000-0000-0000-0000000e9501']::uuid[])),
  '00000000-0000-0000-0000-0000000e9301:72:0,00000000-0000-0000-0000-0000000e9302:75:3',
  'the board reader gives a teammate both completed, non-test rounds with their scores');
SELECT is(
  (SELECT count(*)::int FROM public.golf_qualifier_board_rounds(ARRAY['00000000-0000-0000-0000-0000000e9501']::uuid[])
   WHERE id IN ('00000000-0000-0000-0000-0000000e9603', '00000000-0000-0000-0000-0000000e9604')),
  0, 'an in-progress round and a test round are not on the board');
SELECT is(
  (SELECT total_score FROM public.golf_teammate_round_totals(ARRAY['00000000-0000-0000-0000-0000000e9601']::uuid[])),
  72, 'the totals reader gives a teammate the round''s total');
SELECT is(
  (SELECT count(*)::int FROM public.golf_rounds WHERE player_id = '00000000-0000-0000-0000-0000000e9302'), 1,
  'a teammate still reads their own round');
SELECT is((SELECT count(*)::int FROM public.golf_player_stats_cache WHERE player_id <> '00000000-0000-0000-0000-0000000e9302'), 0,
  'a teammate reads no stats-cache row but their own');
RESET ROLE;

-- ============================================================================
-- Outsiders: a player on another team (Q), an inactive member (I), another team's coach (R)
-- ============================================================================
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000e9106');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_board_rounds(ARRAY['00000000-0000-0000-0000-0000000e9501']::uuid[])), 0,
  'a player on another team gets no board rounds');
SELECT is((SELECT count(*)::int FROM public.golf_teammate_round_totals(ARRAY['00000000-0000-0000-0000-0000000e9601']::uuid[])), 0,
  'a player on another team gets no round total');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000e9601'), 0,
  'a player on another team reads no round');
SELECT is((SELECT count(*)::int FROM public.golf_holes WHERE round_id = '00000000-0000-0000-0000-0000000e9601'), 0,
  'a player on another team reads no hole');
RESET ROLE;
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000e9105');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_board_rounds(ARRAY['00000000-0000-0000-0000-0000000e9501']::uuid[])), 0,
  'an inactive member gets no board rounds (as before: the teammate rule was active members only)');
RESET ROLE;
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000e9102');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000e9601'), 0,
  'another team''s coach reads no round');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_board_rounds(ARRAY['00000000-0000-0000-0000-0000000e9501']::uuid[])), 0,
  'another team''s coach gets no board rounds');
RESET ROLE;

-- ============================================================================
-- The player (P) keeps their own rows
-- ============================================================================
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000e9103');
SELECT is((SELECT notes FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000e9601'), 'private note',
  'the player reads their own full round');
SELECT is((SELECT count(*)::int FROM public.golf_holes WHERE round_id = '00000000-0000-0000-0000-0000000e9601'), 1,
  'the player reads their own holes');
SELECT is((SELECT count(*)::int FROM public.golf_shots WHERE round_id = '00000000-0000-0000-0000-0000000e9601'), 1,
  'the player reads their own shots');
SELECT is((SELECT count(*)::int FROM public.golf_player_stats_cache WHERE player_id = '00000000-0000-0000-0000-0000000e9301'), 1,
  'the player reads their own stats-cache row');
SELECT lives_ok($$SELECT * FROM public.get_player_stats_summary('00000000-0000-0000-0000-0000000e9301')$$,
  'the player reads their own stats summary');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000e9602'), 0,
  'the player reads no row of a teammate''s round either');
RESET ROLE;

-- ============================================================================
-- The team's coach (H) keeps every read
-- ============================================================================
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000e9101');
SELECT is((SELECT notes FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000e9601'), 'private note',
  'the team''s coach reads the full round');
SELECT is((SELECT count(*)::int FROM public.golf_holes WHERE round_id = '00000000-0000-0000-0000-0000000e9601'), 1,
  'the team''s coach reads its holes');
SELECT is((SELECT count(*)::int FROM public.golf_shots WHERE round_id = '00000000-0000-0000-0000-0000000e9601'), 1,
  'the team''s coach reads its shots');
SELECT is((SELECT count(*)::int FROM public.golf_player_stats_cache WHERE player_id = '00000000-0000-0000-0000-0000000e9301'), 1,
  'the team''s coach reads the player''s stats-cache row');
SELECT lives_ok($$SELECT * FROM public.get_player_stats_summary('00000000-0000-0000-0000-0000000e9301')$$,
  'the team''s coach reads the player''s stats summary');
RESET ROLE;

-- ============================================================================
-- Argument limits
-- ============================================================================
SELECT pg_temp.as_user('00000000-0000-0000-0000-0000000e9104');
SELECT throws_ok(
  $$SELECT * FROM public.golf_qualifier_board_rounds((SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 201)))$$,
  '22023', NULL, 'the board reader refuses more than 200 ids');
SELECT is((SELECT count(*)::int FROM public.golf_teammate_round_totals(NULL)), 0, 'a null id list returns nothing');
RESET ROLE;

-- 0. The migration never leaves a coach's no-team read without 120200's
-- three RESTRICTIVE UPDATE policies.
SELECT is(
    (
        SELECT count(*)::int FROM pg_catalog.pg_policies
        WHERE
            schemaname = 'public'
            AND permissive = 'RESTRICTIVE'
            AND cmd = 'UPDATE'
            AND policyname LIKE 'golf\_%\_update\_no\_team\_owner\_only'
    ),
    3,
    'the three no-team owner-only UPDATE policies exist'
);

SELECT * FROM finish();
ROLLBACK;
