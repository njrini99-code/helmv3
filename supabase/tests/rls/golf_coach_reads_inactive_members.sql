-- pgTAP contract for 20261202120200_golf_coach_reads_inactive_members.sql (stats audit 2026-12-02, S6).
--
-- A coach reads an inactive member's per-round stats rows, and verify_coach_owns_player is true for them; a pending or
-- removed member, a member of another team and an unrelated player stay denied, and the coach's ALL policy is untouched.
--
-- The fixture: CA coaches team TA; CB coaches team TB. On TA: P1 active, P2 inactive, P3 pending, P4 removed. P5 is
-- active on TB. Each player has one completed round with a stats row. Ids use the 0000...0c6xxx range.
--
-- Change 3 (owner decision 2026-12-02): a coach reads a member's rounds logged with no team. P2 (inactive on TA) also has a
-- no-team round (6506) and a round on team TC (6507), which neither CA nor CB coaches; P1 (active) has a no-team round
-- (6508); P4 (removed) has a no-team round (6509). Rounds 6506 and 6507 each have one hole.
--
-- Round scope (Codex review on #2719, fixed 2026-12-03): P2 has moved on and is ACTIVE on TC, which CA does not coach. P2's
-- stats rows for the no-team round (6506) and the TC round (6507) exist; CA reads the first and never the second.

BEGIN;
\ir _helpers.sql

SELECT plan(28);

SET LOCAL session_replication_role = replica;
DO $$
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    ('00000000-0000-0000-0000-0000000c6c01', 'c6-coach-a@helm.test', 'authenticated'),
    ('00000000-0000-0000-0000-0000000c6c02', 'c6-coach-b@helm.test', 'authenticated'),
    ('00000000-0000-0000-0000-0000000c6b01', 'c6-p1@helm.test', 'authenticated'),
    ('00000000-0000-0000-0000-0000000c6b02', 'c6-p2@helm.test', 'authenticated'),
    ('00000000-0000-0000-0000-0000000c6b03', 'c6-p3@helm.test', 'authenticated'),
    ('00000000-0000-0000-0000-0000000c6b04', 'c6-p4@helm.test', 'authenticated'),
    ('00000000-0000-0000-0000-0000000c6b05', 'c6-p5@helm.test', 'authenticated')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.users (id, email, role) VALUES
    ('00000000-0000-0000-0000-0000000c6c01', 'c6-coach-a@helm.test', 'coach'),
    ('00000000-0000-0000-0000-0000000c6c02', 'c6-coach-b@helm.test', 'coach'),
    ('00000000-0000-0000-0000-0000000c6b01', 'c6-p1@helm.test', 'player'),
    ('00000000-0000-0000-0000-0000000c6b02', 'c6-p2@helm.test', 'player'),
    ('00000000-0000-0000-0000-0000000c6b03', 'c6-p3@helm.test', 'player'),
    ('00000000-0000-0000-0000-0000000c6b04', 'c6-p4@helm.test', 'player'),
    ('00000000-0000-0000-0000-0000000c6b05', 'c6-p5@helm.test', 'player')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, type) VALUES
    ('00000000-0000-0000-0000-0000000c6101', 'C6 Org A', 'college'),
    ('00000000-0000-0000-0000-0000000c6102', 'C6 Org B', 'college'),
    ('00000000-0000-0000-0000-0000000c6103', 'C6 Org C', 'college');
  INSERT INTO public.golf_teams (id, name, join_code, gender, organization_id) VALUES
    ('00000000-0000-0000-0000-0000000c6201', 'C6 Team A', 'C6TEAMA1', 'mens', '00000000-0000-0000-0000-0000000c6101'),
    ('00000000-0000-0000-0000-0000000c6202', 'C6 Team B', 'C6TEAMB1', 'mens', '00000000-0000-0000-0000-0000000c6102'),
    ('00000000-0000-0000-0000-0000000c6203', 'C6 Team C', 'C6TEAMC1', 'mens', '00000000-0000-0000-0000-0000000c6103');
  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES
    ('00000000-0000-0000-0000-0000000c6301', '00000000-0000-0000-0000-0000000c6c01', '00000000-0000-0000-0000-0000000c6101'),
    ('00000000-0000-0000-0000-0000000c6302', '00000000-0000-0000-0000-0000000c6c02', '00000000-0000-0000-0000-0000000c6102')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_coach_staff (team_id, coach_id, role, is_primary) VALUES
    ('00000000-0000-0000-0000-0000000c6201', '00000000-0000-0000-0000-0000000c6301', 'head_coach', true),
    ('00000000-0000-0000-0000-0000000c6202', '00000000-0000-0000-0000-0000000c6302', 'head_coach', true);
  INSERT INTO public.golf_players (id, user_id, first_name, last_name) VALUES
    ('00000000-0000-0000-0000-0000000c6401', '00000000-0000-0000-0000-0000000c6b01', 'Pone', 'Active'),
    ('00000000-0000-0000-0000-0000000c6402', '00000000-0000-0000-0000-0000000c6b02', 'Ptwo', 'Inactive'),
    ('00000000-0000-0000-0000-0000000c6403', '00000000-0000-0000-0000-0000000c6b03', 'Pthree', 'Pending'),
    ('00000000-0000-0000-0000-0000000c6404', '00000000-0000-0000-0000-0000000c6b04', 'Pfour', 'Removed'),
    ('00000000-0000-0000-0000-0000000c6405', '00000000-0000-0000-0000-0000000c6b05', 'Pfive', 'OtherTeam')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.golf_team_members (player_id, team_id, status) VALUES
    ('00000000-0000-0000-0000-0000000c6401', '00000000-0000-0000-0000-0000000c6201', 'active'),
    ('00000000-0000-0000-0000-0000000c6402', '00000000-0000-0000-0000-0000000c6201', 'inactive'),
    ('00000000-0000-0000-0000-0000000c6403', '00000000-0000-0000-0000-0000000c6201', 'pending'),
    ('00000000-0000-0000-0000-0000000c6404', '00000000-0000-0000-0000-0000000c6201', 'removed'),
    ('00000000-0000-0000-0000-0000000c6405', '00000000-0000-0000-0000-0000000c6202', 'active'),
    ('00000000-0000-0000-0000-0000000c6402', '00000000-0000-0000-0000-0000000c6203', 'active');
  INSERT INTO public.golf_rounds (id, player_id, team_id, round_date, status, round_type) VALUES
    ('00000000-0000-0000-0000-0000000c6501', '00000000-0000-0000-0000-0000000c6401', '00000000-0000-0000-0000-0000000c6201', CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6502', '00000000-0000-0000-0000-0000000c6402', '00000000-0000-0000-0000-0000000c6201', CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6503', '00000000-0000-0000-0000-0000000c6403', '00000000-0000-0000-0000-0000000c6201', CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6504', '00000000-0000-0000-0000-0000000c6404', '00000000-0000-0000-0000-0000000c6201', CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6505', '00000000-0000-0000-0000-0000000c6405', '00000000-0000-0000-0000-0000000c6202', CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6506', '00000000-0000-0000-0000-0000000c6402', NULL, CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6507', '00000000-0000-0000-0000-0000000c6402', '00000000-0000-0000-0000-0000000c6203', CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6508', '00000000-0000-0000-0000-0000000c6401', NULL, CURRENT_DATE, 'completed', 'tournament'),
    ('00000000-0000-0000-0000-0000000c6509', '00000000-0000-0000-0000-0000000c6404', NULL, CURRENT_DATE, 'completed', 'tournament');
  INSERT INTO public.golf_holes (round_id, hole_number, par, score) VALUES
    ('00000000-0000-0000-0000-0000000c6506', 1, 4, 5),
    ('00000000-0000-0000-0000-0000000c6507', 1, 4, 4);
  INSERT INTO public.golf_round_stats_cache (id, round_id, player_id, greens_hit, total_putts) VALUES
    ('00000000-0000-0000-0000-0000000c6601', '00000000-0000-0000-0000-0000000c6501', '00000000-0000-0000-0000-0000000c6401', 10, 31),
    ('00000000-0000-0000-0000-0000000c6602', '00000000-0000-0000-0000-0000000c6502', '00000000-0000-0000-0000-0000000c6402', 11, 30),
    ('00000000-0000-0000-0000-0000000c6603', '00000000-0000-0000-0000-0000000c6503', '00000000-0000-0000-0000-0000000c6403', 12, 29),
    ('00000000-0000-0000-0000-0000000c6604', '00000000-0000-0000-0000-0000000c6504', '00000000-0000-0000-0000-0000000c6404', 13, 28),
    ('00000000-0000-0000-0000-0000000c6605', '00000000-0000-0000-0000-0000000c6505', '00000000-0000-0000-0000-0000000c6405', 14, 27),
    ('00000000-0000-0000-0000-0000000c6606', '00000000-0000-0000-0000-0000000c6506', '00000000-0000-0000-0000-0000000c6402', 9, 33),
    ('00000000-0000-0000-0000-0000000c6607', '00000000-0000-0000-0000-0000000c6507', '00000000-0000-0000-0000-0000000c6402', 15, 26);
END $$;
SET LOCAL session_replication_role = origin;

-- Structure
SELECT ok(
  EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'golf_round_stats_cache'
    AND policyname = 'Coaches can view team round stats' AND cmd = 'SELECT' AND position('inactive' IN qual) > 0),
  'the coach round-stats SELECT policy reads inactive members');
SELECT ok(
  EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'golf_round_stats_cache'
    AND policyname = 'Coaches can view team round stats' AND cmd = 'SELECT' AND position('golf_readable_round_ids' IN qual) > 0),
  'the inactive branch is limited to rounds the coach can read');
SELECT ok(
  EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'golf_round_stats_cache'
    AND policyname = 'Coaches can manage round stats cache' AND cmd = 'ALL' AND position('inactive' IN qual) = 0),
  'the coach ALL policy is unchanged (active members only)');
SELECT ok(
  EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'golf_rounds'
    AND policyname = 'golf_rounds_select_coach_member_no_team' AND cmd = 'SELECT'),
  'the coach no-team round SELECT policy exists');

-- verify_coach_owns_player, as the definer function is called (the app passes the session user)
SELECT ok(public.verify_coach_owns_player('00000000-0000-0000-0000-0000000c6401', '00000000-0000-0000-0000-0000000c6c01'), 'owns: an active member');
SELECT ok(public.verify_coach_owns_player('00000000-0000-0000-0000-0000000c6402', '00000000-0000-0000-0000-0000000c6c01'), 'owns: an inactive member');
SELECT ok(NOT public.verify_coach_owns_player('00000000-0000-0000-0000-0000000c6403', '00000000-0000-0000-0000-0000000c6c01'), 'not: a pending member');
SELECT ok(NOT public.verify_coach_owns_player('00000000-0000-0000-0000-0000000c6404', '00000000-0000-0000-0000-0000000c6c01'), 'not: a removed member');
SELECT ok(NOT public.verify_coach_owns_player('00000000-0000-0000-0000-0000000c6405', '00000000-0000-0000-0000-0000000c6c01'), 'not: another team''s player');
SELECT ok(NOT public.verify_coach_owns_player('00000000-0000-0000-0000-0000000c6402', '00000000-0000-0000-0000-0000000c6c02'), 'not: another team''s coach, for an inactive member');

-- The stats rows, as coach CA
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000c6c01", "role": "authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6501'), 1, 'coach reads an active member''s stats row');
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6502'), 1, 'coach reads an inactive member''s stats row');
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6503'), 0, 'coach does not read a pending member''s stats row');
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6504'), 0, 'coach does not read a removed member''s stats row');
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6505'), 0, 'coach does not read another team''s stats row');
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6506'), 1, 'coach reads an inactive member''s stats row for their no-team round');
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6507'), 0, 'coach does not read a moved-on inactive member''s stats row for a round on their new team');
-- Change 3: no-team rounds of members
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000c6506'), 1, 'coach reads an inactive member''s no-team round');
SELECT is((SELECT count(*)::int FROM public.golf_holes WHERE round_id = '00000000-0000-0000-0000-0000000c6506'), 1, 'coach reads the holes of an inactive member''s no-team round');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000c6508'), 1, 'coach reads an active member''s no-team round');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000c6507'), 0, 'coach does not read the member''s round on another team');
SELECT is((SELECT count(*)::int FROM public.golf_holes WHERE round_id = '00000000-0000-0000-0000-0000000c6507'), 0, 'coach does not read the holes of the member''s round on another team');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id = '00000000-0000-0000-0000-0000000c6509'), 0, 'coach does not read a removed member''s no-team round');
-- Reads only (3c): the coach updates neither the no-team round nor its holes.
DO $$
DECLARE n int;
BEGIN
  UPDATE public.golf_rounds SET team_id = '00000000-0000-0000-0000-0000000c6201' WHERE id = '00000000-0000-0000-0000-0000000c6506';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('c6.upd_round', n::text, true);
  UPDATE public.golf_holes SET score = 3 WHERE round_id = '00000000-0000-0000-0000-0000000c6506';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('c6.upd_hole', n::text, true);
END $$;
SELECT is(current_setting('c6.upd_round'), '0', 'coach cannot update (or move onto their team) a member''s no-team round');
SELECT is(current_setting('c6.upd_hole'), '0', 'coach cannot update the holes of a member''s no-team round');
RESET ROLE;

-- The coach of the other team does not see the inactive member's row
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "00000000-0000-0000-0000-0000000c6c02", "role": "authenticated"}';
SELECT is((SELECT count(*)::int FROM public.golf_round_stats_cache WHERE round_id = '00000000-0000-0000-0000-0000000c6502'), 0, 'another team''s coach does not read the inactive member''s row');
SELECT is((SELECT count(*)::int FROM public.golf_rounds WHERE id IN ('00000000-0000-0000-0000-0000000c6506', '00000000-0000-0000-0000-0000000c6507')), 0, 'another team''s coach reads neither the member''s no-team round nor their round on team C');
SELECT is((SELECT count(*)::int FROM public.golf_holes WHERE round_id IN ('00000000-0000-0000-0000-0000000c6506', '00000000-0000-0000-0000-0000000c6507')), 0, 'another team''s coach reads neither round''s holes');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
