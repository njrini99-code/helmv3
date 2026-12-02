-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Practice audit 2026-12-01, finding 2 (P0), part 2 of 2: closes the leak.
-- WHY: The SELECT policy on golf_practice_plan_versions let any active player
--   of a team read the live version's full body: every group's players, the
--   rotation grid and every course pairing (players may be minors). The same
--   policy governs Realtime, so a player could also subscribe to the rows.
--   Players now read through golf_practice_plan_player_view and
--   golf_practice_plan_player_live (20261201090000), which return the body
--   projected for the caller.
-- WHAT: The policy keeps only its coach branch. Nothing else changes: coaches
--   read every version of their team's plans as before; the grants are as
--   before (authenticated keeps SELECT, which RLS now holds to coaches).
-- WHO: Coaches of the team (public.is_golf_team_coach). No player row is
--   readable directly any more.
-- ORDER: After 20261201090000. Apply to production only once an app build
--   that reads players' plans through the RPCs is live: before that, a
--   player's Practice, plan page and Calendar plan rows read nothing.
-- RISK: Policy swap on one table (brief lock, lock_timeout 3s). Players lose
--   direct reads by design. Checked on the local stack: no policy or
--   SECURITY INVOKER function other than the own-work lines policy (moved to a
--   helper in 20261201090000) reads this table as the caller.
-- ROLLBACK: supabase/rollbacks/
--   20261201090100_golf_practice_plan_versions_coach_only.rollback.sql
--   (re-opens the P0; read it first).
-- VERIFY: SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname = 'public'
-- VERIFY: AND tablename = 'golf_practice_plan_versions' AND policyname =
-- VERIFY: 'golf_practice_plan_versions_select' AND qual NOT LIKE
-- VERIFY: '%is_golf_team_player%' AND qual LIKE '%is_golf_team_coach%';
-- VERIFY: SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname = 'public'
-- VERIFY: AND tablename = 'golf_practice_plan_versions' HAVING count(*) = 1;

SET lock_timeout = '3s';

DROP POLICY IF EXISTS golf_practice_plan_versions_select
ON public.golf_practice_plan_versions;
CREATE POLICY golf_practice_plan_versions_select
ON public.golf_practice_plan_versions
FOR SELECT TO authenticated
USING (public.is_golf_team_coach(team_id));
