-- ROLLBACK CAPTURE for supabase/migrations/20261201090100_golf_practice_plan_versions_coach_only.sql
--
-- Forward change (held; not applied anywhere but the local stack when this file
-- was written): golf_practice_plan_versions_select loses its two player
-- branches and becomes coach-only.
--
-- Prior state: the policy as 20261026010000_golf_practice_plans.sql created it
-- (applied to production 2026-11-15 per HELD.md). It was NOT captured from the
-- live production catalog: the agent that wrote this had no read-only SQL
-- access to production. Before applying the forward migration, capture it:
--   select pg_get_expr(polqual, polrelid) from pg_policy
--    where polrelid = 'public.golf_practice_plan_versions'::regclass
--      and polname = 'golf_practice_plan_versions_select';
-- and, if it differs from the USING clause below, replace the clause below
-- with what production returned.
--
-- WHAT THIS ROLLBACK COSTS: it RE-OPENS the P0 privacy leak (practice audit
-- 2026-12-01, finding 2). Every active player of a team can again select the
-- full live body with the browser key, and receive it over Realtime: every
-- group's players, the rotation grid and every course pairing. Players may be
-- minors. Roll back only if the forward change broke a reader that cannot be
-- fixed forward quickly, and re-apply as soon as it is fixed. The app keeps
-- working either way: it reads players' plans through the RPCs of
-- 20261201090000, which this rollback does not touch.
--
-- Run as postgres, in one transaction.
--
-- Metadata (fill on apply):
--   forward commit:          (the commit carrying the forward migration on main)
--   forward applied to prod: ____________________ (timestamp, by owner)
--   rollback applied:        ____________________ (timestamp, by owner)
--   approval:                owner; record the apply in supabase/migrations/HELD.md
--   Sentry window:           24 hours after apply: no new issue tagged
--                            feature practice_plans (practice.plan, practice.home)
--
-- VERIFY (after): select qual like '%is_golf_team_player%' from pg_policies where schemaname = 'public' and tablename = 'golf_practice_plan_versions' and policyname = 'golf_practice_plan_versions_select';

BEGIN;
SET LOCAL lock_timeout = '3s';

DROP POLICY IF EXISTS golf_practice_plan_versions_select
ON public.golf_practice_plan_versions;
CREATE POLICY golf_practice_plan_versions_select
ON public.golf_practice_plan_versions
FOR SELECT TO authenticated
USING (
    public.is_golf_team_coach(team_id)
    OR (is_live AND kind = 'event' AND public.is_golf_team_player(team_id))
    OR (
        is_live AND kind = 'makeup' AND public.is_golf_team_player(team_id)
        AND EXISTS (
            SELECT 1 FROM public.golf_players AS gp
            WHERE
                gp.id = golf_practice_plan_versions.for_player_id
                AND gp.user_id = (SELECT auth.uid())
        )
    )
);

COMMIT;
