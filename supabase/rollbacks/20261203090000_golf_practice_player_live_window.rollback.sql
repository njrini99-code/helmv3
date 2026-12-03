-- ROLLBACK for supabase/migrations/20261203090000_golf_practice_player_live_window.sql
--
-- Forward change (held; not applied anywhere when this file was written):
-- golf_practice_plan_player_rows(uuid, uuid) and
-- golf_practice_plan_player_live(uuid) are dropped and replaced by
-- golf_practice_plan_player_rows(uuid, uuid, timestamptz, timestamptz) and
-- golf_practice_plan_player_live(uuid, timestamptz, timestamptz), which take
-- the Calendar's window; golf_practice_plan_player_view(uuid) is re-created to
-- call the new _player_rows. No table, policy or row changed.
--
-- Prior state: the three functions as 20261201090000 created them (applied to
-- production 2026-12-03 through db:apply's body, per HELD.md). The bodies
-- below are that file's, byte for byte; they were NOT captured from the live
-- catalog (no database access from the agent that wrote this). Before
-- applying the forward migration, capture them read-only:
--   select p.oid::regprocedure, md5(p.prosrc) from pg_proc p
--    where p.pronamespace = 'public'::regnamespace
--      and p.proname in ('golf_practice_plan_player_rows',
--        'golf_practice_plan_player_live', 'golf_practice_plan_player_view');
-- and, if a body differs from the one below, use what production returned
-- (pg_get_functiondef).
--
-- WHAT THIS ROLLBACK COSTS: the Calendar's windowed read is gone again, so on
-- a team with more than 200 live plans an older month's practices lose their
-- Plan row (the bug the forward file fixes). The app keeps working: its
-- windowed call answers PGRST202 once PostgREST has reloaded and it reads the
-- team-only call instead (src/clubhouse/data/calendar.ts); in the seconds
-- before the reload the windowed call can answer 42883 and the Plan row is
-- left off. Every other caller names only p_team_id or p_plan_id.
--
-- Run as postgres, in one transaction (db:apply's path wraps the file in one;
-- add no BEGIN/COMMIT).
--
-- Metadata (fill on apply):
--   forward commit:          (the commit carrying the forward migration on main)
--   forward applied to prod: ____________________ (timestamp, by owner)
--   rollback applied:        ____________________ (timestamp, by owner)
--   approval:                owner; record the apply in supabase/migrations/HELD.md
--   Sentry window:           24 hours after apply: no new issue tagged
--                            feature practice_plans
--
-- VERIFY (after): select to_regprocedure('public.golf_practice_plan_player_live(uuid)') is not null and to_regprocedure('public.golf_practice_plan_player_rows(uuid, uuid)') is not null and to_regprocedure('public.golf_practice_plan_player_live(uuid, timestamptz, timestamptz)') is null and to_regprocedure('public.golf_practice_plan_player_rows(uuid, uuid, timestamptz, timestamptz)') is null;
-- VERIFY (after): select has_function_privilege('authenticated', 'public.golf_practice_plan_player_live(uuid)', 'EXECUTE') and not has_function_privilege('anon', 'public.golf_practice_plan_player_live(uuid)', 'EXECUTE') and not has_function_privilege('authenticated', 'public.golf_practice_plan_player_rows(uuid, uuid)', 'EXECUTE');
-- VERIFY (after): select not exists (select 1 from public.golf_practice_plan_player_view(null::uuid));

SET LOCAL lock_timeout = '3s';

DROP FUNCTION IF EXISTS public.golf_practice_plan_player_live(
    uuid, timestamptz, timestamptz
);
DROP FUNCTION IF EXISTS public.golf_practice_plan_player_rows(
    uuid, uuid, timestamptz, timestamptz
);

-- 20261201090000's bodies, verbatim.
-- The caller's readable live versions, body projected for them. p_team and
--   p_plan narrow it; NULL means any. Not granted: the two wrappers below are
--   the API.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_rows(
    p_team uuid,
    p_plan uuid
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
       --   player (the coach's live version stays until taken down).
       (v.kind = 'event' AND EXISTS (
         SELECT 1 FROM public.golf_events e
          WHERE e.id = v.event_id
            AND e.status IS DISTINCT FROM 'cancelled'
            AND e.cancelled_at IS NULL
       ))
       OR (v.kind = 'makeup' AND EXISTS (
         SELECT 1 FROM public.golf_players gp
          WHERE gp.id = v.for_player_id AND gp.user_id = (SELECT auth.uid())
       ))
     )
   ORDER BY v.published_at DESC, v.plan_id
   LIMIT 200;
$$;

-- A player's live plans on a team (NULL: every team they play on), newest
--   first, at most 200.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_live(
    p_team_id uuid DEFAULT NULL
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
  SELECT * FROM public.golf_practice_plan_player_rows(p_team_id, NULL);
$$;

-- One plan's live version as the caller may read it: no row when there is no
--   live version, or the caller may not read it.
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
  SELECT * FROM public.golf_practice_plan_player_rows(NULL, p_plan_id)
   WHERE p_plan_id IS NOT NULL;
$$;

-- 20261201090000's grants on these three.
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_rows(uuid, uuid)
FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_live(uuid)
FROM public, anon;
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_view(uuid)
FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_live(uuid)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_view(uuid)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_rows(uuid, uuid)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_live(uuid)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_view(uuid)
TO service_role;
