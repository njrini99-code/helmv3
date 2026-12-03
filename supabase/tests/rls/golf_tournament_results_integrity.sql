-- pgTAP contract for 20261202130000_golf_tournament_results_integrity.sql
-- (Tournaments audit 2026-12-01: bugs 1, 2, 3, 4, 6, 7 and 8). Held: runs only
-- on a stack that has the file applied (npm run test:rls).
--
-- Cases: substitutions default on; create makes our field row; a score write
-- on a final round is refused (round_closed) and passes after Reopen round
-- (reason required); a cancelled round needs a reason, is closed to writes and
-- official ignores it; official freezes writes (official); a coach's note is
-- moved to the coach-only table and a teammate cannot read it; the player sees
-- the PUBLISHED lineup, not a draft saved after it; the new trigger functions
-- are SECURITY DEFINER with search_path '' and not executable by authenticated;
-- the player's linked GolfHelm round takes no hole write while the tournament
-- round is final (round_closed) or the event is official (official), and takes
-- one again after Reopen round; the same holds for its shots.
--
-- Plan: 2 structural + 2 create + 4 freeze and reopen + 4 cancelled/official
-- + 3 notes + 2 published snapshot + 4 linked holes + 4 linked shots = 25.

BEGIN;
\ir _helpers.sql

SELECT plan(25);

DO $$
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    ('00000000-0000-0000-0000-000000229001', 'coach@integrity.test', 'authenticated'),
    ('00000000-0000-0000-0000-000000229002', 'p2@integrity.test', 'authenticated'),
    ('00000000-0000-0000-0000-000000229003', 'p3@integrity.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, type) VALUES
    ('00000000-0000-0000-0000-000000229201', 'Integrity Org', 'college')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_teams (id, name, join_code, organization_id) VALUES
    ('00000000-0000-0000-0000-000000229301', 'Integrity Team', 'GINTEGTM', '00000000-0000-0000-0000-000000229201')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES
    ('00000000-0000-0000-0000-000000229401', '00000000-0000-0000-0000-000000229001', '00000000-0000-0000-0000-000000229201')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_coach_staff (team_id, coach_id) VALUES
    ('00000000-0000-0000-0000-000000229301', '00000000-0000-0000-0000-000000229401')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_players (id, user_id, first_name, last_name) VALUES
    ('00000000-0000-0000-0000-000000229502', '00000000-0000-0000-0000-000000229002', 'P', 'Two'),
    ('00000000-0000-0000-0000-000000229503', '00000000-0000-0000-0000-000000229003', 'P', 'Three')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_members (team_id, player_id, status) VALUES
    ('00000000-0000-0000-0000-000000229301', '00000000-0000-0000-0000-000000229502', 'active'),
    ('00000000-0000-0000-0000-000000229301', '00000000-0000-0000-0000-000000229503', 'active')
  ON CONFLICT DO NOTHING;
  -- The GolfHelm round player 2 scores the tournament round on (linked below).
  INSERT INTO public.golf_rounds (id, player_id, team_id, round_date, status) VALUES
    ('00000000-0000-0000-0000-000000229701', '00000000-0000-0000-0000-000000229502',
     '00000000-0000-0000-0000-000000229301', current_date, 'in_progress')
  ON CONFLICT DO NOTHING;
END $$;

-- Structural
SELECT is(
  (SELECT count(*)::int FROM unnest(ARRAY[
      'helm_private.guard_tournament_score_write()',
      'helm_private.tournament_score_note_private()',
      'helm_private.ensure_tournament_us_row()',
      'helm_private.guard_tournament_linked_holes()']) AS f(sig)
    JOIN pg_proc p ON p.oid = to_regprocedure(f.sig)
    WHERE p.prosecdef AND p.proconfig = ARRAY['search_path=""']
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')),
  4,
  'the four trigger functions are SECURITY DEFINER, search_path "", not executable by anon or authenticated'
);
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.golf_tournament_score_notes'::regclass)
  AND NOT has_table_privilege('anon', 'public.golf_tournament_score_notes', 'SELECT'),
  'score notes have RLS on and nothing for anon'
);

-- The coach creates an event (no substitutions in the payload).
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229001", "role": "authenticated"}';
DO $$
BEGIN
  PERFORM set_config('tour.id', public.golf_tournament_create('{"team_id": "00000000-0000-0000-0000-000000229301", "name": "Integrity Classic", "start_date": "2026-11-02", "end_date": "2026-11-03", "rounds": [{"date": "2026-11-02"}, {"date": "2026-11-03"}]}'::jsonb)::text, true);
  PERFORM set_config('tour.r1', (SELECT round_event_id::text FROM public.golf_tournament_rounds WHERE tournament_id = current_setting('tour.id')::uuid AND round_number = 1), true);
  PERFORM set_config('tour.r2', (SELECT round_event_id::text FROM public.golf_tournament_rounds WHERE tournament_id = current_setting('tour.id')::uuid AND round_number = 2), true);
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
SELECT ok((SELECT substitutions FROM public.golf_tournaments WHERE id = current_setting('tour.id')::uuid), 'substitutions are on by default (T1)');
SELECT is(
  (SELECT count(*)::int FROM public.golf_tournament_field_teams WHERE tournament_id = current_setting('tour.id')::uuid AND is_us),
  1, 'the event has exactly one row of our own in the field'
);

-- Lineup, publish, then a draft change that must not reach the player.
DO $$
BEGIN
  PERFORM public.golf_tournament_set_entries(current_setting('tour.id')::uuid,
    '[{"player_id": "00000000-0000-0000-0000-000000229502", "role": "lineup", "slot": 1},
      {"player_id": "00000000-0000-0000-0000-000000229503", "role": "alternate"}]'::jsonb, NULL);
  PERFORM public.golf_tournament_publish(current_setting('tour.id')::uuid, NULL);
  PERFORM public.golf_tournament_set_entries(current_setting('tour.id')::uuid,
    '[{"player_id": "00000000-0000-0000-0000-000000229503", "role": "lineup", "slot": 1},
      {"player_id": "00000000-0000-0000-0000-000000229502", "role": "alternate"}]'::jsonb, NULL);
END $$;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229003", "role": "authenticated"}';
SELECT is(
  public.golf_tournament_my_lineup(current_setting('tour.id')::uuid)->>'role', 'alternate',
  'the player sees the published lineup (alternate), not the draft saved after it (T3)'
);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229001", "role": "authenticated"}';
SELECT public.golf_tournament_publish(current_setting('tour.id')::uuid, NULL);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229003", "role": "authenticated"}';
SELECT is(
  public.golf_tournament_my_lineup(current_setting('tour.id')::uuid)->>'role', 'lineup',
  'after the coach publishes again the player sees the new lineup'
);

-- Round 1: live, a score with a note, then final.
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229001", "role": "authenticated"}';
SELECT public.golf_tournament_set_round_status(current_setting('tour.r1')::uuid, 'live', NULL);
INSERT INTO public.golf_tournament_player_rounds (round_event_id, team_id, player_id, entered_total, status, note)
VALUES (current_setting('tour.r1')::uuid, '00000000-0000-0000-0000-000000229301', '00000000-0000-0000-0000-000000229503', 74, 'wd', 'Sick after nine');
-- Player 2's card is a linked GolfHelm round (the hole by hole path).
INSERT INTO public.golf_tournament_player_rounds (round_event_id, team_id, player_id, round_id)
VALUES (current_setting('tour.r1')::uuid, '00000000-0000-0000-0000-000000229301',
        '00000000-0000-0000-0000-000000229502', '00000000-0000-0000-0000-000000229701');
SELECT is(
  (SELECT note FROM public.golf_tournament_player_rounds WHERE round_event_id = current_setting('tour.r1')::uuid AND player_id = '00000000-0000-0000-0000-000000229503'),
  NULL, 'the note is not kept on the row teammates can read'
);
SELECT is(
  (SELECT note FROM public.golf_tournament_score_notes WHERE round_event_id = current_setting('tour.r1')::uuid AND player_id = '00000000-0000-0000-0000-000000229503'),
  'Sick after nine', 'the coach''s note is in the coach-only table'
);
SELECT public.golf_tournament_set_round_status(current_setting('tour.r1')::uuid, 'final', NULL);

SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229002", "role": "authenticated"}';
SELECT is(
  (SELECT count(*)::int FROM public.golf_tournament_score_notes),
  0, 'a teammate cannot read the note once the round is final (T13)'
);

SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229001", "role": "authenticated"}';
SELECT throws_ok(
  $$UPDATE public.golf_tournament_player_rounds SET entered_total = 71 WHERE round_event_id = current_setting('tour.r1')::uuid AND player_id = '00000000-0000-0000-0000-000000229503'$$,
  'P0001', 'round_closed', 'a score on a final round cannot change'
);
-- The linked round's holes freeze with the tournament round (the player writes).
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229002", "role": "authenticated"}';
SELECT throws_ok(
  $$INSERT INTO public.golf_holes (round_id, hole_number, par, score)
    VALUES ('00000000-0000-0000-0000-000000229701', 1, 4, 5)$$,
  'P0001', 'round_closed', 'a hole on the linked round of a final tournament round is refused'
);
SELECT throws_ok(
  $$INSERT INTO public.golf_shots (round_id, hole_number, shot_number)
    VALUES ('00000000-0000-0000-0000-000000229701', 1, 1)$$,
  'P0001', 'round_closed', 'a shot on the linked round of a final tournament round is refused'
);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229001", "role": "authenticated"}';
SELECT throws_ok(
  $$SELECT public.golf_tournament_set_round_status(current_setting('tour.r1')::uuid, 'live', NULL)$$,
  'P0001', 'reason_required', 'reopening a final round needs a reason'
);
SELECT lives_ok(
  $$SELECT public.golf_tournament_set_round_status(current_setting('tour.r1')::uuid, 'live', 'Scorecard corrected')$$,
  'a reopen with a reason passes'
);
SELECT lives_ok(
  $$UPDATE public.golf_tournament_player_rounds SET entered_total = 71 WHERE round_event_id = current_setting('tour.r1')::uuid AND player_id = '00000000-0000-0000-0000-000000229503'$$,
  'after the reopen the score can change'
);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229002", "role": "authenticated"}';
SELECT lives_ok(
  $$INSERT INTO public.golf_holes (round_id, hole_number, par, score)
    VALUES ('00000000-0000-0000-0000-000000229701', 1, 4, 5)$$,
  'after the reopen the linked round takes a hole again'
);
SELECT lives_ok(
  $$INSERT INTO public.golf_shots (round_id, hole_number, shot_number)
    VALUES ('00000000-0000-0000-0000-000000229701', 1, 1)$$,
  'after the reopen the linked round takes a shot again'
);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229001", "role": "authenticated"}';
SELECT public.golf_tournament_set_round_status(current_setting('tour.r1')::uuid, 'final', NULL);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229002", "role": "authenticated"}';
SELECT throws_ok(
  $$UPDATE public.golf_holes SET score = 4 WHERE round_id = '00000000-0000-0000-0000-000000229701'$$,
  'P0001', 'round_closed', 'a hole of the linked round cannot change once the round is final again'
);
SELECT throws_ok(
  $$UPDATE public.golf_shots SET hole_number = 2 WHERE round_id = '00000000-0000-0000-0000-000000229701'$$,
  'P0001', 'round_closed', 'a shot of the linked round cannot change once the round is final again'
);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229001", "role": "authenticated"}';

-- Round 2 washes out: cancelled needs a reason, doesn't lock writes open, and official ignores it.
SELECT throws_ok(
  $$SELECT public.golf_tournament_set_round_status(current_setting('tour.r2')::uuid, 'cancelled', NULL)$$,
  'P0001', 'reason_required', 'cancelling a round needs a reason'
);
SELECT public.golf_tournament_set_round_status(current_setting('tour.r2')::uuid, 'cancelled', 'Rained out');
SELECT throws_ok(
  $$INSERT INTO public.golf_tournament_player_rounds (round_event_id, team_id, player_id, entered_total)
    VALUES (current_setting('tour.r2')::uuid, '00000000-0000-0000-0000-000000229301', '00000000-0000-0000-0000-000000229503', 70)$$,
  'P0001', 'round_closed', 'a cancelled round takes no new score'
);
SELECT lives_ok(
  $$SELECT public.golf_tournament_mark(current_setting('tour.id')::uuid, 'official', NULL)$$,
  'official passes with one final round and one cancelled round'
);
SELECT throws_ok(
  $$DELETE FROM public.golf_tournament_player_rounds WHERE round_event_id = current_setting('tour.r1')::uuid$$,
  'P0001', 'official', 'official results freeze every score write'
);
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-000000229002", "role": "authenticated"}';
SELECT throws_ok(
  $$DELETE FROM public.golf_holes WHERE round_id = '00000000-0000-0000-0000-000000229701'$$,
  'P0001', 'official', 'official results freeze the linked round''s holes too'
);
SELECT throws_ok(
  $$DELETE FROM public.golf_shots WHERE round_id = '00000000-0000-0000-0000-000000229701'$$,
  'P0001', 'official', 'official results freeze the linked round''s shots too'
);

SELECT * FROM finish();
ROLLBACK;
