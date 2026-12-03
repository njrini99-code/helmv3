-- Qualifiers audit 2026-12-02 (20261202090000): coach score corrections (Q1), WD/DQ with a reason (Q10), and the
-- staff-scoped names of entrants the roster no longer shows (Q11). The WD/DQ on a reopened squad (Codex review of
-- PR #2717) is 20261203090200's golf_set_qualifier_entry_status, which the replay applies after 20261202090000: the
-- three checks on P3 below fail on 20261202090000's body alone, which refuses any selection row.
BEGIN;
\ir _helpers.sql
SELECT plan(42);

-- Fixture: team X with coach H, players P1 (active), P2 (left: removed) and P3 (inactive); team Y with coach R
-- and player Q. Qualifier QX on team X, entrants P1, P2 and P3.
DO $$
DECLARE
  u_h uuid := '00000000-0000-0000-0000-0000000f3101'; u_r uuid := '00000000-0000-0000-0000-0000000f3102';
  u_p1 uuid := '00000000-0000-0000-0000-0000000f3103'; u_p2 uuid := '00000000-0000-0000-0000-0000000f3104';
  u_q uuid := '00000000-0000-0000-0000-0000000f3105';
  c_h uuid := '00000000-0000-0000-0000-0000000f3201'; c_r uuid := '00000000-0000-0000-0000-0000000f3202';
  p_1 uuid := '00000000-0000-0000-0000-0000000f3301'; p_2 uuid := '00000000-0000-0000-0000-0000000f3302';
  p_q uuid := '00000000-0000-0000-0000-0000000f3303'; p_3 uuid := '00000000-0000-0000-0000-0000000f3304';
  o_1 uuid := '00000000-0000-0000-0000-0000000f3401';
  t_x uuid := '00000000-0000-0000-0000-0000000f3411'; t_y uuid := '00000000-0000-0000-0000-0000000f3412';
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    (u_h, 'qadj-h@helm.test', 'authenticated'), (u_r, 'qadj-r@helm.test', 'authenticated'),
    (u_p1, 'qadj-p1@helm.test', 'authenticated'), (u_p2, 'qadj-p2@helm.test', 'authenticated'),
    (u_q, 'qadj-q@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email, role) VALUES
    (u_h, 'qadj-h@helm.test', 'coach'), (u_r, 'qadj-r@helm.test', 'coach'), (u_p1, 'qadj-p1@helm.test', 'player'),
    (u_p2, 'qadj-p2@helm.test', 'player'), (u_q, 'qadj-q@helm.test', 'player')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, type) VALUES (o_1, 'pgtap-qadj-org', 'college') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES (c_h, u_h, o_1), (c_r, u_r, o_1) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_players (id, user_id, first_name, last_name) VALUES
    (p_1, u_p1, 'Ann', 'One'), (p_2, u_p2, 'Ben', 'Gone'), (p_q, u_q, 'Quinn', 'Other'), (p_3, NULL, 'Cal', 'Rest')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_teams (id, name, join_code, organization_id, gender) VALUES
    (t_x, 'pgtap-qadj-X', 'PGQAX1', o_1, 'mens'), (t_y, 'pgtap-qadj-Y', 'PGQAY1', o_1, 'womens')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_coach_staff (team_id, coach_id, role, is_primary) VALUES
    (t_x, c_h, 'head_coach', true), (t_y, c_r, 'head_coach', true) ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_members (team_id, player_id, status) VALUES
    (t_x, p_1, 'active'), (t_x, p_2, 'active'), (t_x, p_3, 'inactive'), (t_y, p_q, 'active') ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_qualifiers (id, team_id, name, start_date, num_rounds, selection_state) VALUES
    ('00000000-0000-0000-0000-0000000f3501', t_x, 'pgtap qadj qualifier', CURRENT_DATE, 3, 'scoring');
  INSERT INTO public.golf_qualifier_entries (qualifier_id, player_id) VALUES
    ('00000000-0000-0000-0000-0000000f3501', p_1), ('00000000-0000-0000-0000-0000000f3501', p_2),
    ('00000000-0000-0000-0000-0000000f3501', p_3);
  -- P2 left the team after entering.
  UPDATE public.golf_team_members SET status = 'removed' WHERE team_id = t_x AND player_id = p_2;
END;
$$;

-- Catalog ------------------------------------------------------------------------------------------------------------
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.golf_qualifier_score_corrections'::regclass), 'corrections: RLS on');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.golf_qualifier_entry_reasons'::regclass), 'entry reasons: RLS on');
SELECT ok(NOT has_function_privilege('anon', 'public.golf_set_qualifier_entry_status(uuid, uuid, text, text)', 'EXECUTE'), 'anon cannot set an entry status');
SELECT ok(NOT has_function_privilege('anon', 'public.golf_qualifier_entrant_names(uuid[])', 'EXECUTE'), 'anon cannot read entrant names');
SELECT ok(NOT has_table_privilege('authenticated', 'public.golf_qualifier_entry_reasons', 'INSERT'), 'reasons are written only by the function');
SELECT ok(NOT has_function_privilege('anon', 'public.golf_qualifier_corrected_scores(uuid[])', 'EXECUTE'), 'anon cannot read corrected totals');
SELECT ok(NOT has_column_privilege('authenticated', 'public.golf_qualifier_score_corrections', 'corrected_at', 'INSERT'), 'the server sets when a correction was made');
SET LOCAL role TO anon;
SELECT throws_ok($$ SELECT * FROM public.golf_qualifier_corrected_scores(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid]) $$, '42501', NULL, 'anon calling corrected totals is refused');
RESET role;

-- Coach H corrects P1's round 2 --------------------------------------------------------------------------------------
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3101", "role": "authenticated"}';
SELECT lives_ok($$
  INSERT INTO public.golf_qualifier_score_corrections (qualifier_id, team_id, player_id, round_number, previous_total, total_score, score_to_par, note)
  VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3411', '00000000-0000-0000-0000-0000000f3301', 2, 80, 76, 4, 'Card added wrong on 14')
$$, 'a coach of the team corrects an entrant''s round');
SELECT throws_ok($$
  INSERT INTO public.golf_qualifier_score_corrections (qualifier_id, team_id, player_id, round_number, total_score, score_to_par, note)
  VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3411', '00000000-0000-0000-0000-0000000f3301', 4, 76, 4, 'Round 4 does not exist')
$$, '42501', NULL, 'a round past the qualifier''s rounds is refused');
SELECT is((SELECT first_name FROM public.golf_qualifier_entrant_names(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid]) WHERE player_id = '00000000-0000-0000-0000-0000000f3302'), 'Ben', 'a coach gets the name of an entrant who left');
SELECT is((SELECT on_team FROM public.golf_qualifier_entrant_names(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid]) WHERE player_id = '00000000-0000-0000-0000-0000000f3302'), false, 'and that they left the team');
SELECT is((SELECT on_team FROM public.golf_qualifier_entrant_names(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid]) WHERE player_id = '00000000-0000-0000-0000-0000000f3304'), false, 'an inactive member is not on_team (active only)');
SELECT is((SELECT member_status FROM public.golf_qualifier_entrant_names(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid]) WHERE player_id = '00000000-0000-0000-0000-0000000f3304'), 'inactive', 'but is still a member, so stays in the field');
-- The id arrays hold at most 50: a longer list is refused, never cut short.
SELECT lives_ok($$ SELECT * FROM public.golf_qualifier_corrected_scores((SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 50))) $$, 'corrected totals: 50 ids is allowed');
SELECT throws_ok($$ SELECT * FROM public.golf_qualifier_corrected_scores((SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 51))) $$, '22023', NULL, 'corrected totals: 51 ids is refused, not truncated');
SELECT lives_ok($$ SELECT * FROM public.golf_qualifier_entrant_names((SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 50))) $$, 'entrant names: 50 ids is allowed');
SELECT throws_ok($$ SELECT * FROM public.golf_qualifier_entrant_names((SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 51))) $$, '22023', NULL, 'entrant names: 51 ids is refused, not truncated');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_entrant_names(ARRAY[]::uuid[])), 0, 'an empty list answers nothing');
-- A later correction of the same round wins (a second one, made later, inserted as the owner to set its time).
RESET role;
INSERT INTO public.golf_qualifier_score_corrections (qualifier_id, team_id, player_id, round_number, total_score, score_to_par, note, corrected_by, corrected_at)
VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3411', '00000000-0000-0000-0000-0000000f3301', 2, 75, 3, 'Second look at 14', '00000000-0000-0000-0000-0000000f3101', now() + interval '1 minute');
-- P1 holds a squad spot for the next check.
INSERT INTO public.golf_qualifier_selections (qualifier_id, player_id, selection_type, selected_by_user_id)
VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3301', 'coach_pick', '00000000-0000-0000-0000-0000000f3101');
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3101", "role": "authenticated"}';
SELECT is((SELECT total_score FROM public.golf_qualifier_corrected_scores(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid]) WHERE player_id = '00000000-0000-0000-0000-0000000f3301' AND round_number = 2), 75, 'the newest correction of a round wins');
SELECT throws_ok($$ SELECT public.golf_set_qualifier_entry_status('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3301', 'withdrawn', 'Sick') $$, '55000', NULL, 'a WD is refused while the player holds a squad spot');
RESET role;
SELECT is((SELECT selection_type FROM public.golf_qualifier_selections WHERE qualifier_id = '00000000-0000-0000-0000-0000000f3501' AND player_id = '00000000-0000-0000-0000-0000000f3301'), 'coach_pick', 'the refused WD leaves the coach''s pick in place');
DELETE FROM public.golf_qualifier_selections WHERE qualifier_id = '00000000-0000-0000-0000-0000000f3501';
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3101", "role": "authenticated"}';
SELECT throws_ok($$ SELECT public.golf_set_qualifier_entry_status('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3301', 'withdrawn', '  ') $$, '22023', NULL, 'a WD needs a reason');
SELECT lives_ok($$ SELECT public.golf_set_qualifier_entry_status('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3301', 'withdrawn', 'Injured wrist') $$, 'a coach withdraws an entrant with a reason');
SELECT is((SELECT reason FROM public.golf_qualifier_entry_reasons WHERE player_id = '00000000-0000-0000-0000-0000000f3301'), 'Injured wrist', 'the coach reads the reason');

-- A reopened squad (closed again; reopen keeps its rows): P3 still holds a place on score from the confirm. A DQ takes
-- them out of the field and drops that stale place in the same call (a coach's pick must still be removed first, above).
-- 20261203090200: before it, the DQ is refused (55000) like the coach's pick above.
RESET role;
UPDATE public.golf_qualifiers SET selection_state = 'closed' WHERE id = '00000000-0000-0000-0000-0000000f3501';
INSERT INTO public.golf_qualifier_selections (qualifier_id, player_id, selection_type, selected_by_user_id)
VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3304', 'top_score', '00000000-0000-0000-0000-0000000f3101');
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3101", "role": "authenticated"}';
SELECT lives_ok($$ SELECT public.golf_set_qualifier_entry_status('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3304', 'disqualified', 'Signed a wrong card') $$, 'on a reopened squad a coach disqualifies a player who held a place on score');
RESET role;
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_selections WHERE qualifier_id = '00000000-0000-0000-0000-0000000f3501' AND player_id = '00000000-0000-0000-0000-0000000f3304'), 0, 'and their stale place on score goes with the DQ');
SELECT is((SELECT status FROM public.golf_qualifier_entries WHERE qualifier_id = '00000000-0000-0000-0000-0000000f3501' AND player_id = '00000000-0000-0000-0000-0000000f3304'), 'disqualified', 'the entry is out of the field');
SET LOCAL role TO authenticated;

-- Player P1 ----------------------------------------------------------------------------------------------------------
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3103", "role": "authenticated"}';
SELECT is((SELECT note FROM public.golf_qualifier_score_corrections WHERE player_id = '00000000-0000-0000-0000-0000000f3301' ORDER BY corrected_at LIMIT 1), 'Card added wrong on 14', 'the player reads the note on their own correction');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_corrected_scores(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid])), 1, 'a team player reads the corrected totals');
SELECT is((SELECT first_name FROM public.golf_qualifier_entrant_names(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid]) WHERE player_id = '00000000-0000-0000-0000-0000000f3302'), NULL, 'a player never gets the name of an entrant who left');
SELECT throws_ok($$
  INSERT INTO public.golf_qualifier_score_corrections (qualifier_id, team_id, player_id, round_number, total_score, score_to_par, note)
  VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3411', '00000000-0000-0000-0000-0000000f3301', 1, 70, -2, 'mine')
$$, '42501', NULL, 'a player cannot correct a score');
SELECT throws_ok($$ SELECT public.golf_set_qualifier_entry_status('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3301', 'entered', NULL) $$, '42501', NULL, 'a player cannot change an entry');

-- Team Y: player Q and coach R see nothing of team X -----------------------------------------------------------------
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3105", "role": "authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_score_corrections), 0, 'another team''s player reads no corrections');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_corrected_scores(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid])), 0, 'nor their totals');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_entrant_names(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid])), 0, 'another team''s player gets no entrants of team X''s qualifier');
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3102", "role": "authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_entry_reasons), 0, 'another team''s coach reads no reasons');
SELECT is((SELECT count(*)::int FROM public.golf_qualifier_entrant_names(ARRAY['00000000-0000-0000-0000-0000000f3501'::uuid])), 0, 'another team''s coach gets no entrants (or names) of team X''s qualifier');

-- Once the squad is confirmed both writes wait for Reopen squad ------------------------------------------------------
RESET role;
UPDATE public.golf_qualifiers SET selection_state = 'selected' WHERE id = '00000000-0000-0000-0000-0000000f3501';
-- P2 holds a place on score on the confirmed squad.
INSERT INTO public.golf_qualifier_selections (qualifier_id, player_id, selection_type, selected_by_user_id)
VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3302', 'top_score', '00000000-0000-0000-0000-0000000f3101');
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000f3101", "role": "authenticated"}';
SELECT throws_ok($$
  INSERT INTO public.golf_qualifier_score_corrections (qualifier_id, team_id, player_id, round_number, total_score, score_to_par, note)
  VALUES ('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3411', '00000000-0000-0000-0000-0000000f3301', 1, 70, -2, 'late')
$$, '42501', NULL, 'no correction while the squad is confirmed');
SELECT throws_ok($$ SELECT public.golf_set_qualifier_entry_status('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3301', 'entered', NULL) $$, '55000', NULL, 'no entry change while the squad is confirmed');
SELECT throws_ok($$ SELECT public.golf_set_qualifier_entry_status('00000000-0000-0000-0000-0000000f3501', '00000000-0000-0000-0000-0000000f3302', 'withdrawn', 'Sick') $$, '55000', NULL, 'no WD of a player on the confirmed squad');

RESET role;
SELECT is((SELECT selection_type FROM public.golf_qualifier_selections WHERE qualifier_id = '00000000-0000-0000-0000-0000000f3501' AND player_id = '00000000-0000-0000-0000-0000000f3302'), 'top_score', 'and their place on the confirmed squad stays');
SELECT * FROM finish();
ROLLBACK;
