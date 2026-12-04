-- pgTAP contract for the attendance guard
-- (20261203120000_golf_event_attendance_player_guard.sql, held: see HELD.md).
--
-- A player writes only their own reply (status, rsvp_at), before the event
-- starts, before its RSVP deadline, and not once it is cancelled. Marks
-- (attendance_status, checked_in, checked_in_at), notes and notified_at are the
-- coach's. Each refusal is paired with what must still work: the player's own
-- reply (insert and upsert), the coach's marks, the coach's late correction,
-- and the service role.
--
-- Plan arithmetic: 4 structural + 8 player refusals + 4 player allowed
-- + 4 coach + 1 service = 21.

BEGIN;
\ir _helpers.sql

SELECT plan(21);

-- ============================================================================
-- Seed. Ids use the 0000...0182xxx range.
--   users:   coach 01; player A 02; player B 03 (inactive member of the team)
--   events (team A): EF future practice; EP started an hour ago; ED future with
--            a deadline in the past; EC future, cancelled; EN future practice
--            nobody has a row on yet
--   attendance: A on EF, EP, ED, EC (pending); B on EF (pending)
-- ============================================================================
DO $$
BEGIN
  INSERT INTO auth.users (id, email, role) VALUES
    ('00000000-0000-0000-0000-000000182001', 'coach@attguard.test',   'authenticated'),
    ('00000000-0000-0000-0000-000000182002', 'playera@attguard.test', 'authenticated'),
    ('00000000-0000-0000-0000-000000182003', 'playerb@attguard.test', 'authenticated')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.organizations (id, name, type) VALUES
    ('00000000-0000-0000-0000-000000182201', 'Att Guard Org', 'college')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.golf_teams (id, name, join_code, organization_id) VALUES
    ('00000000-0000-0000-0000-000000182301', 'Att Guard Team', 'GATTGRD1', '00000000-0000-0000-0000-000000182201')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.golf_coaches (id, user_id, organization_id) VALUES
    ('00000000-0000-0000-0000-000000182401', '00000000-0000-0000-0000-000000182001', '00000000-0000-0000-0000-000000182201')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.golf_team_coach_staff (team_id, coach_id) VALUES
    ('00000000-0000-0000-0000-000000182301', '00000000-0000-0000-0000-000000182401')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.golf_players (id, user_id, first_name, last_name) VALUES
    ('00000000-0000-0000-0000-000000182502', '00000000-0000-0000-0000-000000182002', 'Play', 'Era'),
    ('00000000-0000-0000-0000-000000182503', '00000000-0000-0000-0000-000000182003', 'Play', 'Erb')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.golf_team_members (team_id, player_id, status) VALUES
    ('00000000-0000-0000-0000-000000182301', '00000000-0000-0000-0000-000000182502', 'active'),
    ('00000000-0000-0000-0000-000000182301', '00000000-0000-0000-0000-000000182503', 'inactive')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.golf_events (id, team_id, title, event_type, start_time, end_time, rsvp_deadline, cancelled_at, status) VALUES
    ('00000000-0000-0000-0000-000000182601', '00000000-0000-0000-0000-000000182301', 'EF', 'practice', now() + interval '2 days', now() + interval '2 days 2 hours', NULL, NULL, 'confirmed'),
    ('00000000-0000-0000-0000-000000182602', '00000000-0000-0000-0000-000000182301', 'EP', 'practice', now() - interval '1 hour', now() + interval '1 hour', NULL, NULL, 'confirmed'),
    ('00000000-0000-0000-0000-000000182603', '00000000-0000-0000-0000-000000182301', 'ED', 'practice', now() + interval '2 days', now() + interval '2 days 2 hours', now() - interval '1 hour', NULL, 'confirmed'),
    ('00000000-0000-0000-0000-000000182604', '00000000-0000-0000-0000-000000182301', 'EC', 'practice', now() + interval '2 days', now() + interval '2 days 2 hours', NULL, now(), 'cancelled'),
    ('00000000-0000-0000-0000-000000182605', '00000000-0000-0000-0000-000000182301', 'EN', 'practice', now() + interval '3 days', now() + interval '3 days 2 hours', NULL, NULL, 'confirmed')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.golf_event_attendance (event_id, player_id, status) VALUES
    ('00000000-0000-0000-0000-000000182601', '00000000-0000-0000-0000-000000182502', 'pending'),
    ('00000000-0000-0000-0000-000000182602', '00000000-0000-0000-0000-000000182502', 'pending'),
    ('00000000-0000-0000-0000-000000182603', '00000000-0000-0000-0000-000000182502', 'pending'),
    ('00000000-0000-0000-0000-000000182604', '00000000-0000-0000-0000-000000182502', 'pending'),
    ('00000000-0000-0000-0000-000000182601', '00000000-0000-0000-0000-000000182503', 'pending')
  ON CONFLICT DO NOTHING;

END $$;

-- ============================================================================
-- Structural
-- ============================================================================
SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.pronamespace = 'helm_private'::regnamespace
      AND p.proname = 'golf_event_attendance_player_guard'
      AND p.prosecdef
      AND p.proconfig = ARRAY['search_path=""']
  ),
  'golf_event_attendance_player_guard is SECURITY DEFINER with search_path = ""'
);
SELECT ok(
  NOT has_function_privilege('authenticated', 'helm_private.golf_event_attendance_player_guard()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'helm_private.golf_event_attendance_player_guard()', 'EXECUTE'),
  'the guard function is not executable by authenticated or anon'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.golf_event_attendance'::regclass
      AND tgname = 'golf_event_attendance_player_guard'
      AND NOT tgisinternal
  ),
  'golf_event_attendance carries the player guard trigger'
);
SELECT ok(
  (SELECT with_check IS NOT NULL FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'golf_event_attendance'
      AND policyname = 'golf_event_attendance_update_coach_or_player'),
  'the update policy has a WITH CHECK'
);

-- ============================================================================
-- The player (A): what is refused
-- ============================================================================
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO
  '{"sub": "00000000-0000-0000-0000-000000182002", "role": "authenticated"}';

SELECT throws_ok(
  $$UPDATE public.golf_event_attendance SET attendance_status = 'present'
    WHERE event_id = '00000000-0000-0000-0000-000000182601'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  '42501', NULL,
  'a player cannot mark their own attendance'
);
SELECT throws_ok(
  $$UPDATE public.golf_event_attendance SET checked_in = true, checked_in_at = now()
    WHERE event_id = '00000000-0000-0000-0000-000000182601'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  '42501', NULL,
  'a player cannot check themselves in'
);
SELECT throws_ok(
  $$UPDATE public.golf_event_attendance SET notes = 'rewritten'
    WHERE event_id = '00000000-0000-0000-0000-000000182601'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  '42501', NULL,
  'a player cannot write the coach''s note'
);
SELECT throws_ok(
  $$UPDATE public.golf_event_attendance SET status = 'excused'
    WHERE event_id = '00000000-0000-0000-0000-000000182601'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  '42501', NULL,
  'a player cannot set a coach-only status'
);
SELECT throws_ok(
  $$UPDATE public.golf_event_attendance SET status = 'accepted', rsvp_at = now()
    WHERE event_id = '00000000-0000-0000-0000-000000182602'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  '42501', NULL,
  'a player cannot reply once the event has started'
);
SELECT throws_ok(
  $$UPDATE public.golf_event_attendance SET status = 'accepted', rsvp_at = now()
    WHERE event_id = '00000000-0000-0000-0000-000000182603'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  '42501', NULL,
  'a player cannot reply after the RSVP deadline'
);
SELECT throws_ok(
  $$UPDATE public.golf_event_attendance SET status = 'accepted', rsvp_at = now()
    WHERE event_id = '00000000-0000-0000-0000-000000182604'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  '42501', NULL,
  'a player cannot reply to a cancelled event'
);
-- A player-written insert has its marks forced empty rather than refused.
INSERT INTO public.golf_event_attendance (event_id, player_id, status, attendance_status, checked_in, checked_in_at, notes)
VALUES ('00000000-0000-0000-0000-000000182605', '00000000-0000-0000-0000-000000182502', 'accepted', 'present', true, now(), 'mine');
SELECT is(
  (SELECT concat_ws(',', status, coalesce(attendance_status, 'null'), checked_in::text, coalesce(notes, 'null'))
     FROM public.golf_event_attendance
    WHERE event_id = '00000000-0000-0000-0000-000000182605'
      AND player_id = '00000000-0000-0000-0000-000000182502'),
  'accepted,null,false,null',
  'a player insert keeps the reply and drops any mark or note sent with it'
);

-- ============================================================================
-- The player (A): what must still work
-- ============================================================================
SELECT lives_ok(
  $$UPDATE public.golf_event_attendance SET status = 'accepted', rsvp_at = now()
    WHERE event_id = '00000000-0000-0000-0000-000000182601'
      AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  'a player can reply before the event and its deadline'
);
SELECT lives_ok(
  $$INSERT INTO public.golf_event_attendance (event_id, player_id, status, rsvp_at)
    VALUES ('00000000-0000-0000-0000-000000182601', '00000000-0000-0000-0000-000000182502', 'declined', now())
    ON CONFLICT (event_id, player_id) DO UPDATE SET status = EXCLUDED.status, rsvp_at = EXCLUDED.rsvp_at$$,
  'the upsert the app uses for a reply still works before the lock'
);
SELECT is(
  (SELECT status FROM public.golf_event_attendance
    WHERE event_id = '00000000-0000-0000-0000-000000182601'
      AND player_id = '00000000-0000-0000-0000-000000182502'),
  'declined',
  'the upserted reply landed'
);
SELECT is(
  (SELECT count(*)::int FROM public.golf_event_attendance
    WHERE player_id = '00000000-0000-0000-0000-000000182503'),
  0,
  'a player still reads none of a teammate''s rows (select policy unchanged)'
);
RESET role;
RESET request.jwt.claims;

-- ============================================================================
-- The coach
-- ============================================================================
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO
  '{"sub": "00000000-0000-0000-0000-000000182001", "role": "authenticated"}';
SELECT lives_ok(
  $$UPDATE public.golf_event_attendance
       SET attendance_status = 'present', checked_in = true, checked_in_at = now()
     WHERE event_id = '00000000-0000-0000-0000-000000182601'
       AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  'a coach can record a mark'
);
SELECT lives_ok(
  $$UPDATE public.golf_event_attendance SET notes = 'late warm-up'
     WHERE event_id = '00000000-0000-0000-0000-000000182601'
       AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  'a coach can write a note'
);
SELECT lives_ok(
  $$UPDATE public.golf_event_attendance SET status = 'accepted', rsvp_at = now()
     WHERE event_id = '00000000-0000-0000-0000-000000182602'
       AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  'a coach can correct a reply after the event started'
);
SELECT lives_ok(
  $$INSERT INTO public.golf_event_attendance (event_id, player_id, status, notified_at)
    VALUES ('00000000-0000-0000-0000-000000182605', '00000000-0000-0000-0000-000000182503', 'pending', now())$$,
  'a coach can invite a player (insert with notified_at)'
);
RESET role;
RESET request.jwt.claims;

-- ============================================================================
-- No user (service role, migrations)
-- ============================================================================
SELECT lives_ok(
  $$UPDATE public.golf_event_attendance SET attendance_status = 'late'
     WHERE event_id = '00000000-0000-0000-0000-000000182603'
       AND player_id = '00000000-0000-0000-0000-000000182502'$$,
  'a write with no signed-in user is not refused'
);

SELECT * FROM finish();
ROLLBACK;
