-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Codex review of PR #2710 (2026-12-03), on 20261201090000. That file was
--   applied to production on 2026-12-03, so the fix is this new file, not an
--   edit of it.
-- WHY: golf_practice_plan_player_live(uuid) returns a player's live plans,
--   newest first, at most 200, with no date window. The Calendar marks a
--   player's practices with their Plan row from it, so on a team with more
--   than 200 live plans an older month's practices lost their Plan row: the
--   200 were the team's newest, not the month shown.
-- WHAT: (1) golf_practice_plan_player_rows(uuid, uuid) becomes
--   golf_practice_plan_player_rows(uuid, uuid, timestamptz, timestamptz). A
--   window (p_from, p_to, either may be NULL) keeps only event plans whose
--   practice overlaps it, read as the Calendar reads its events (it starts
--   before p_to, and ends on or after p_from or, with no end, starts on or
--   after it), and is applied before the 200 cap. Make-ups have no practice
--   and are left out of a windowed read. With no window the rows are exactly
--   what 20261201090000 returns.
--   (2) golf_practice_plan_player_live(uuid) becomes
--   golf_practice_plan_player_live(uuid, timestamptz, timestamptz), p_from and
--   p_to DEFAULT NULL, so a call naming only p_team_id (the app in production
--   today, Practice home, the plan reads) reads what it read before.
--   (3) golf_practice_plan_player_view(uuid): same signature and result; its
--   body now calls the four-argument _player_rows with no window.
--   The two old signatures are dropped first. A new signature is a second
--   function, and with both present a call naming only p_team_id would be
--   ambiguous to Postgres and to PostgREST. Nothing else calls them (their
--   only callers are the two wrappers replaced here, and the app's RPCs).
-- WHO: unchanged from 20261201090000. authenticated and service_role may
--   execute _player_live and _player_view; _player_rows is service_role only
--   (the wrappers call it as its owner); anon may execute none of them.
-- APP: works before and after this file. Before it, the Calendar's windowed
--   call is PGRST202 (no such signature) and it calls again with p_team_id
--   alone, as it read before the window (src/clubhouse/data/calendar.ts).
--   After it, the windowed call reads the month shown; every other caller
--   names only p_team_id or p_plan_id and reads what it read before.
-- ORDER: after 20261201090000 (applied). Independent of 20261201090100 and
--   20261203090100. Apply any time, before or after the app deploy.
-- RISK: LOW. Functions only: no table, column, policy or row change. db:apply
--   sends the file in one transaction, so no caller ever sees neither
--   signature; a call from the app in production resolves to the new
--   function as soon as the transaction commits.
-- LOCKS: none on any table; DROP and CREATE FUNCTION change the catalog only.
--   lock_timeout 3s.
-- ROLLBACK: supabase/rollbacks/
--   20261203090000_golf_practice_player_live_window.rollback.sql restores the
--   three bodies and the grants 20261201090000 put on production.
-- VERIFY: SELECT 1 WHERE has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_player_live(uuid, timestamptz,
-- VERIFY: timestamptz)', 'EXECUTE') AND NOT has_function_privilege('anon',
-- VERIFY: 'public.golf_practice_plan_player_live(uuid, timestamptz,
-- VERIFY: timestamptz)', 'EXECUTE') AND NOT
-- VERIFY: has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_player_rows(uuid, uuid, timestamptz,
-- VERIFY: timestamptz)', 'EXECUTE') AND NOT
-- VERIFY: has_function_privilege('anon',
-- VERIFY: 'public.golf_practice_plan_player_view(uuid)', 'EXECUTE');
-- VERIFY: SELECT 1 WHERE to_regprocedure(
-- VERIFY: 'public.golf_practice_plan_player_live(uuid)') IS NULL AND
-- VERIFY: to_regprocedure('public.golf_practice_plan_player_rows(uuid, uuid)')
-- VERIFY: IS NULL;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc WHERE pronamespace =
-- VERIFY: 'public'::regnamespace AND proname IN
-- VERIFY: ('golf_practice_plan_player_live', 'golf_practice_plan_player_rows',
-- VERIFY: 'golf_practice_plan_player_view') AND prosecdef AND
-- VERIFY: 'search_path=""' = ANY (proconfig) HAVING count(*) = 3;
-- VERIFY: SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM
-- VERIFY: public.golf_practice_plan_player_live(NULL::uuid)) AND NOT EXISTS
-- VERIFY: (SELECT 1 FROM public.golf_practice_plan_player_view(NULL::uuid));

SET LOCAL lock_timeout = '3s';

DROP FUNCTION IF EXISTS public.golf_practice_plan_player_live(uuid);
DROP FUNCTION IF EXISTS public.golf_practice_plan_player_rows(uuid, uuid);

-- The caller's readable live versions, body projected for them. p_team and
--   p_plan narrow it; NULL means any. A window (p_from, p_to, either may be
--   NULL) keeps only event plans whose practice overlaps it, read as the
--   Calendar reads its events: it starts before p_to and ends on or after
--   p_from (or, with no end, starts on or after it). Make-ups have no practice
--   and are left out of a windowed read. Not granted: the two wrappers below
--   are the API.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_rows(
    p_team uuid,
    p_plan uuid,
    p_from timestamptz,
    p_to timestamptz
)
RETURNS TABLE (
    plan_id uuid,
    version integer,
    title text,
    kind text,
    event_id uuid,
    team_id uuid,
    body jsonb,
    published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT v.plan_id, v.version, v.title, v.kind, v.event_id, v.team_id,
         public.golf_practice_plan_player_body(v.body, me.player_id),
         v.published_at
    FROM public.golf_practice_plan_versions v
    CROSS JOIN LATERAL (
      SELECT gp.id AS player_id
        FROM public.golf_team_members m
        JOIN public.golf_players gp ON gp.id = m.player_id
       WHERE m.team_id = v.team_id
         AND m.status = 'active'::public.team_member_status
         AND gp.user_id = (SELECT auth.uid())
       ORDER BY (gp.id = v.for_player_id) DESC NULLS LAST, gp.id
       LIMIT 1
    ) me
   WHERE v.is_live
     AND (p_team IS NULL OR v.team_id = p_team)
     -- Unscoped (NULL team): only the caller's own active teams are scanned;
     --   the membership join below decides who reads either way.
     AND (p_team IS NOT NULL OR p_plan IS NOT NULL
          OR v.team_id IN (SELECT public.get_current_player_team_ids()))
     AND (p_plan IS NULL OR v.plan_id = p_plan)
     AND (
       -- R20: an event plan whose practice was called off is no plan to a
       --   player (the coach's live version stays until taken down). The
       --   window is applied here, before the cap below.
       (v.kind = 'event' AND EXISTS (
         SELECT 1 FROM public.golf_events e
          WHERE e.id = v.event_id
            AND e.status IS DISTINCT FROM 'cancelled'
            AND e.cancelled_at IS NULL
            AND (p_to IS NULL OR e.start_time < p_to)
            AND (p_from IS NULL OR e.end_time >= p_from
                 OR e.start_time >= p_from)
       ))
       OR (v.kind = 'makeup' AND p_from IS NULL AND p_to IS NULL AND EXISTS (
         SELECT 1 FROM public.golf_players gp
          WHERE gp.id = v.for_player_id AND gp.user_id = (SELECT auth.uid())
       ))
     )
   ORDER BY v.published_at DESC, v.plan_id
   LIMIT 200;
$$;

-- A player's live plans on a team (NULL: every team they play on), newest
--   first, at most 200. With a window, only the event plans whose practice
--   overlaps it (the Calendar's read).
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_live(
    p_team_id uuid DEFAULT NULL,
    p_from timestamptz DEFAULT NULL,
    p_to timestamptz DEFAULT NULL
)
RETURNS TABLE (
    plan_id uuid,
    version integer,
    title text,
    kind text,
    event_id uuid,
    team_id uuid,
    body jsonb,
    published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT * FROM public.golf_practice_plan_player_rows(p_team_id, NULL, p_from,
      p_to);
$$;

-- One plan's live version as the caller may read it: no row when there is no
--   live version, or the caller may not read it. Unchanged but for the call
--   to the four-argument _player_rows (the two-argument one is dropped above).
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_view(
    p_plan_id uuid
)
RETURNS TABLE (
    plan_id uuid,
    version integer,
    title text,
    kind text,
    event_id uuid,
    team_id uuid,
    body jsonb,
    published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT * FROM public.golf_practice_plan_player_rows(NULL, p_plan_id, NULL,
      NULL)
   WHERE p_plan_id IS NOT NULL;
$$;

-- The grants of 20261201090000, on the new signatures. _player_view keeps its
--   own across CREATE OR REPLACE; they are restated so a re-run states them.
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_rows(
    uuid, uuid, timestamptz, timestamptz
)
FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_live(
    uuid, timestamptz, timestamptz
)
FROM public, anon;
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_view(uuid)
FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_live(
    uuid, timestamptz, timestamptz
)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_view(uuid)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_rows(
    uuid, uuid, timestamptz, timestamptz
)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_live(
    uuid, timestamptz, timestamptz
)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_view(uuid)
TO service_role;
