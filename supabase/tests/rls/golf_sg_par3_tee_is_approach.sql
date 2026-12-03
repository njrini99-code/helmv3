-- S4 (stats audit 2026-12-02): a tee shot on a par 3 is an Approach shot, as the
-- penalty branch and the TypeScript engine (getStrokesGainedCategory) already say
-- (migration 20261202120000_golf_sg_par3_tee_is_approach.sql). A par-4 tee shot
-- stays Off the tee. Both SG functions are checked: calculate_round_strokes_gained
-- (returns the split) and recalculate_round_strokes_gained (stores it).

BEGIN;
\ir _helpers.sql

SELECT plan(9);

INSERT INTO auth.users (id, email, role) VALUES
  ('00000000-0000-0000-c301-000000000000', 'sg-par3-fixture@helm.test', 'authenticated')
ON CONFLICT DO NOTHING;
INSERT INTO public.users (id, email, role) VALUES
  ('00000000-0000-0000-c301-000000000000', 'sg-par3-fixture@helm.test', 'player')
ON CONFLICT DO NOTHING;
INSERT INTO public.golf_players (id, user_id, first_name) VALUES
  ('00000000-0000-0000-cc31-000000000000', '00000000-0000-0000-c301-000000000000', 'SG Par3 Fixture')
ON CONFLICT DO NOTHING;

-- Round A, one par 3: a 180 yd tee shot (shot_type 'tee') to 20 ft, then two putts.
INSERT INTO public.golf_rounds (id, player_id, round_date, status, round_type)
VALUES ('00000000-0000-0000-a301-000000000000', '00000000-0000-0000-cc31-000000000000', CURRENT_DATE, 'in_progress', 'practice');
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-c301-000000000000', 'role', 'authenticated')::text, true);
INSERT INTO public.golf_holes (id, round_id, hole_number, par) VALUES ('00000000-0000-0000-b301-000000000000', '00000000-0000-0000-a301-000000000000', 1, 3);
SELECT set_config('request.jwt.claims', '', true);
INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type, lie_before, lie_after, distance_to_hole_before, distance_unit_before, distance_to_hole_after, distance_unit_after, result, putt_made, is_penalty) VALUES ('00000000-0000-0000-d301-000000000001', '00000000-0000-0000-a301-000000000000', '00000000-0000-0000-b301-000000000000', 1, 1, 'tee', 'tee', 'green', 180, 'yards', 20, 'feet', 'green', NULL, NULL);
INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type, lie_before, lie_after, distance_to_hole_before, distance_unit_before, distance_to_hole_after, distance_unit_after, result, putt_made, is_penalty) VALUES ('00000000-0000-0000-d301-000000000002', '00000000-0000-0000-a301-000000000000', '00000000-0000-0000-b301-000000000000', 1, 2, 'putting', 'green', 'green', 20, 'feet', 2, 'feet', 'green', NULL, NULL);
INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type, lie_before, lie_after, distance_to_hole_before, distance_unit_before, distance_to_hole_after, distance_unit_after, result, putt_made, is_penalty) VALUES ('00000000-0000-0000-d301-000000000003', '00000000-0000-0000-a301-000000000000', '00000000-0000-0000-b301-000000000000', 1, 3, 'putting', 'green', 'green', 2, 'feet', 0, 'feet', 'hole', TRUE, NULL);

-- Round B, one par 4 (the control): a 400 yd tee shot to the fairway at 150 yd, an approach to 20 ft, two putts.
INSERT INTO public.golf_rounds (id, player_id, round_date, status, round_type)
VALUES ('00000000-0000-0000-a302-000000000000', '00000000-0000-0000-cc31-000000000000', CURRENT_DATE, 'in_progress', 'practice');
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-c301-000000000000', 'role', 'authenticated')::text, true);
INSERT INTO public.golf_holes (id, round_id, hole_number, par) VALUES ('00000000-0000-0000-b302-000000000000', '00000000-0000-0000-a302-000000000000', 1, 4);
SELECT set_config('request.jwt.claims', '', true);
INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type, lie_before, lie_after, distance_to_hole_before, distance_unit_before, distance_to_hole_after, distance_unit_after, result, putt_made, is_penalty) VALUES ('00000000-0000-0000-d302-000000000001', '00000000-0000-0000-a302-000000000000', '00000000-0000-0000-b302-000000000000', 1, 1, 'tee', 'tee', 'fairway', 400, 'yards', 150, 'yards', 'fairway', NULL, NULL);
INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type, lie_before, lie_after, distance_to_hole_before, distance_unit_before, distance_to_hole_after, distance_unit_after, result, putt_made, is_penalty) VALUES ('00000000-0000-0000-d302-000000000002', '00000000-0000-0000-a302-000000000000', '00000000-0000-0000-b302-000000000000', 1, 2, 'approach', 'fairway', 'green', 150, 'yards', 20, 'feet', 'green', NULL, NULL);
INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type, lie_before, lie_after, distance_to_hole_before, distance_unit_before, distance_to_hole_after, distance_unit_after, result, putt_made, is_penalty) VALUES ('00000000-0000-0000-d302-000000000003', '00000000-0000-0000-a302-000000000000', '00000000-0000-0000-b302-000000000000', 1, 3, 'putting', 'green', 'green', 20, 'feet', 2, 'feet', 'green', NULL, NULL);
INSERT INTO public.golf_shots (id, round_id, hole_id, hole_number, shot_number, shot_type, lie_before, lie_after, distance_to_hole_before, distance_unit_before, distance_to_hole_after, distance_unit_after, result, putt_made, is_penalty) VALUES ('00000000-0000-0000-d302-000000000004', '00000000-0000-0000-a302-000000000000', '00000000-0000-0000-b302-000000000000', 1, 4, 'putting', 'green', 'green', 2, 'feet', 0, 'feet', 'hole', TRUE, NULL);

-- The par-3 tee shot's own strokes gained, from the curve the functions read (no team: scale 1).
CREATE TEMP TABLE par3_expect AS
SELECT round((public.sg_expected_strokes('tee', 180, 1.0) - public.sg_expected_strokes('green', 20 / 3.0, 1.0) - 1)::numeric, 3) AS tee_shot,
       round((public.sg_expected_strokes('tee', 400, 1.0) - public.sg_expected_strokes('fairway', 150, 1.0) - 1)::numeric, 3) AS par4_tee_shot;

SELECT is((SELECT sg_tee FROM public.calculate_round_strokes_gained('00000000-0000-0000-a301-000000000000')), 0::numeric,
  'par 3: the tee shot adds nothing to Off the tee');
SELECT is((SELECT sg_approach FROM public.calculate_round_strokes_gained('00000000-0000-0000-a301-000000000000')), (SELECT tee_shot FROM par3_expect),
  'par 3: the tee shot is Approach');
SELECT ok((SELECT tee_shot FROM par3_expect) <> 0, 'the fixture''s par-3 tee shot has strokes gained to move');
SELECT is((SELECT sg_tee FROM public.calculate_round_strokes_gained('00000000-0000-0000-a302-000000000000')), (SELECT par4_tee_shot FROM par3_expect),
  'par 4: the tee shot stays Off the tee');

-- recalculate_round_strokes_gained stores the same split (golf_rounds keeps 2 decimals; the per-round cache 3).
SELECT public.recalculate_round_strokes_gained('00000000-0000-0000-a301-000000000000');
SELECT public.recalculate_round_strokes_gained('00000000-0000-0000-a302-000000000000');
SELECT ok(abs((SELECT strokes_gained_tee FROM public.golf_rounds WHERE id = '00000000-0000-0000-a301-000000000000')) < 0.006,
  'recalculate stores no Off the tee for the par 3');
SELECT ok(abs((SELECT strokes_gained_approach FROM public.golf_rounds WHERE id = '00000000-0000-0000-a301-000000000000') - (SELECT tee_shot FROM par3_expect)) < 0.006,
  'recalculate stores the par-3 tee shot in Approach');
SELECT ok(abs((SELECT strokes_gained_approach FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-a301-000000000000') - (SELECT tee_shot FROM par3_expect)) < 0.0006,
  'recalculate writes the par-3 tee shot to the per-round cache as Approach');
SELECT ok(abs((SELECT strokes_gained_tee FROM public.golf_rounds WHERE id = '00000000-0000-0000-a302-000000000000') - (SELECT par4_tee_shot FROM par3_expect)) < 0.006,
  'recalculate keeps the par-4 tee shot in Off the tee');

-- The penalty branch already said par 3 is Approach; the shot branch now uses the same test.
SELECT ok(
  (SELECT prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'recalculate_round_strokes_gained')
    LIKE '%WHEN shot_type=''tee'' THEN (CASE WHEN par=3 THEN ''approach'' ELSE ''off_tee'' END)%',
  'the shot branch mirrors the penalty branch''s par check');

SELECT * FROM finish();
ROLLBACK;
