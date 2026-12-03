-- ROLLBACK CAPTURE for supabase/migrations/20261201090000_golf_practice_plan_player_view.sql
--
-- Forward change (held; not applied anywhere but the local stack when this file
-- was written): adds golf_practice_plan_player_body, _player_rows,
-- _player_live, _player_view and _version_is_live, and rewrites the
-- golf_practice_plan_lines_select policy to call _version_is_live in place of
-- its subquery on golf_practice_plan_versions.
--
-- Prior state: none of the five functions existed. The lines policy is as
-- 20261026010000_golf_practice_plans.sql created it (applied to production
-- 2026-11-15 per HELD.md). It was NOT captured from the live production
-- catalog (no read-only SQL access from the agent that wrote this). Before
-- applying the forward migration, capture it:
--   select pg_get_expr(polqual, polrelid) from pg_policy
--    where polrelid = 'public.golf_practice_plan_lines'::regclass
--      and polname = 'golf_practice_plan_lines_select';
-- and, if it differs from the USING clause below, use what production returned.
--
-- ORDER: roll back 20261201090100 FIRST. With versions coach-only, the restored
-- lines policy's subquery runs under the player's RLS and finds nothing, so
-- players would lose their own-work lines.
--
-- WHAT THIS ROLLBACK COSTS: an app build that reads players' plans through the
-- RPCs reads them as "Practice unavailable" (a missing function is
-- PGRST202, mapped by isPracticeMissing), and Calendar leaves the Plan row off
-- players' practices. Only roll back together with the app.
--
-- Run as postgres, in one transaction.
--
-- Metadata (fill on apply):
--   forward commit:          (the commit carrying the forward migration on main)
--   forward applied to prod: ____________________ (timestamp, by owner)
--   rollback applied:        ____________________ (timestamp, by owner)
--   approval:                owner; record the apply in supabase/migrations/HELD.md
--   Sentry window:           24 hours after apply: no new issue tagged
--                            feature practice_plans
--
-- VERIFY (after): select count(*) = 0 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('golf_practice_plan_player_body', 'golf_practice_plan_player_rows', 'golf_practice_plan_player_live', 'golf_practice_plan_player_view', 'golf_practice_plan_version_is_live');
-- VERIFY (after): select qual like '%golf_practice_plan_versions%' from pg_policies where schemaname = 'public' and tablename = 'golf_practice_plan_lines' and policyname = 'golf_practice_plan_lines_select';

BEGIN;
SET LOCAL lock_timeout = '3s';

DROP POLICY IF EXISTS golf_practice_plan_lines_select
ON public.golf_practice_plan_lines;
CREATE POLICY golf_practice_plan_lines_select ON public.golf_practice_plan_lines
FOR SELECT TO authenticated
USING (
    public.is_golf_team_coach(team_id)
    OR (
        public.is_golf_team_player(team_id)
        AND EXISTS (
            SELECT 1 FROM public.golf_players AS gp
            WHERE
                gp.id = golf_practice_plan_lines.player_id
                AND gp.user_id = (SELECT auth.uid())
        )
        AND EXISTS (
            SELECT 1 FROM public.golf_practice_plan_versions AS v
            WHERE
                v.plan_id = golf_practice_plan_lines.plan_id
                AND v.version = golf_practice_plan_lines.version
                AND v.is_live
        )
    )
);

DROP FUNCTION IF EXISTS public.golf_practice_plan_player_view(uuid);
DROP FUNCTION IF EXISTS public.golf_practice_plan_player_live(uuid);
DROP FUNCTION IF EXISTS public.golf_practice_plan_player_rows(uuid, uuid);
DROP FUNCTION IF EXISTS public.golf_practice_plan_player_body(jsonb, uuid);
DROP FUNCTION IF EXISTS public.golf_practice_plan_version_is_live(uuid, integer);

COMMIT;
