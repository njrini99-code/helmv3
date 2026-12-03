-- A coach reads an inactive member's full figures (stats audit 2026-12-02, S6).
-- STATUS: WRITTEN — HOLD — NOT APPLIED. Owner decides (HELD.md):
-- it widens what a coach can read, and what verify_coach_owns_player lets a
-- coach do, from active members to active and inactive ones.
--
-- WHAT IS WRONG TODAY. The roster is a team's active and inactive members
-- (Roster and Stats list both, a pending or removed row is not on it). But two
-- checks still say "active" only, so for an inactive player a coach gets:
--   * golf_round_stats_cache, policy "Coaches can view team round stats":
--     no row, so the greens, fairways, putts, scrambling and sand figures of
--     the player's own Stats page come back empty with no error (the rounds,
--     holes and shots read by the round's team, so those do load);
--   * public.verify_coach_owns_player(player, user): false, so the shot-level
--     actions behind the page (getSprayChartData; getDetailedStats now has its
--     own check, `detailedStatsScope` in stats-data.ts) answer
--     an empty set.
--
-- WHAT CHANGES.
--   1. "Coaches can view team round stats" (SELECT only) also reads INACTIVE
--      members, but only their rows for rounds the coach can already read
--      (round_id IN golf_readable_round_ids(): the coach's teams' rounds and,
--      with change 3, the member's no-team rounds). An inactive member may
--      have moved on: without the round scope a coach of their old team would
--      read the cached figures (greens, fairways, putts, scrambling) of every
--      round they play for their new team (Codex review on #2719, P1; fixed
--      2026-12-03 before this file was applied). The active branch is kept
--      exactly as live (see "Not changed" below). The ALL policy "Coaches can
--      manage round stats cache" is NOT touched (its write side is its own
--      finding).
--   2. verify_coach_owns_player(p_player_id, p_user_id) is true for a coach
--      staffing a team the player is an active OR inactive member of. Same
--      signature, language, SECURITY DEFINER, search_path and owner;
--      CREATE OR REPLACE keeps the grants.
--
-- WHO CALLS verify_coach_owns_player (the blast radius of change 2; each now
-- also accepts a coach of an INACTIVE member, never a pending or removed one,
-- never another team's coach):
--   * src/lib/auth/verify-player-access.ts (verifyPlayerAccess, the canonical
--     check), used by the stats actions (stats-data.ts, stats-leak-maps.ts),
--     Clubhouse Stats' shared context (src/clubhouse/data/stats-detail.ts),
--     player-fingerprint.ts, round-reviews.ts, round-review-system.ts and
--     v3/goals.ts (goal writes for a player);
--   * helm_private's round recap writer
--     (supabase/schemas/functions/helm_private.sql,
--     the recap RPC), which lets the coach store a round's AI recap.
-- An inactive member is still on the roster the coach manages, so reading
-- their figures and writing their goals and recaps is the roster's own rule.
--
--   3. (Owner decision, 2 Dec 2026, S2.) A coach reads the rounds a member
--      logged with NO team (golf_rounds.team_id IS NULL), when the player is
--      an active or inactive member of a team the coach staffs. A round on
--      ANOTHER team stays out (its team's coaches read it, as today). Pending
--      and removed members' no-team rounds stay out. Two pieces:
--        a. new SELECT policy "golf_rounds_select_coach_member_no_team" on
--           golf_rounds (the existing coach policies need a team_id);
--        b. golf_readable_round_ids() gains the same branch, so the holes and
--           shots of those rounds load (golf_holes_select, golf_shots_select,
--           and golf_shot_detail_round_ids() for putt/approach-miss details).
--      Blast radius of 3b: every coach read of holes and shots (Stats,
--      CoachHelm, round detail) now also returns these rounds' rows. Players'
--      and teammates' reads are unchanged.
--        c. reads only: three RESTRICTIVE UPDATE policies (golf_rounds,
--           golf_holes, golf_shots, "..._update_no_team_owner_only"). The coach
--           UPDATE branches already match a member's rounds whatever their
--           team, and only the SELECT denial kept them off no-team rounds;
--           without 3c, 3a/3b would let a coach edit those rounds and move
--           them onto their team. Writes stay exactly as before this file.
--
-- Team figures: every team figure reads ACTIVE members only (stats-team.ts,
-- home.ts, coachhelm-team.ts), whatever these allow. But those reads select
-- rounds by player_id through RLS, so once change 3 is live an active
-- member's no-team rounds also count in Coach Home, Roster and Team Stats.
-- That is the owner's rule (one rule, no team_id filter in code).
--
-- Not changed (owner's call, 2026-12-03): the ACTIVE branch of "Coaches can
-- view team round stats" is keyed by player, not by the round's team, so a
-- coach already reads an active member's stats-cache rows for rounds on
-- another team, e.g. a transferred player's rounds with their old team (live
-- before this file too). The app only asks for cache rows of rounds it could
-- read. Adding the same round scope to the active branch closes it; that
-- changes a live read, so it waits for the owner.
--
-- ORDER (either works). Applied first (the intended order): everything below
-- runs. Applied after 20261202140000 (Q6 teammate-round reads): each policy
-- is created only if missing (Q6 installs the three no-team UPDATE policies
-- when 120200 has not run), and golf_readable_round_ids is NOT redefined (Q6's
-- version has the coach no-team branch and no teammate branch; redefining it
-- would put the teammate branch back). A NOTICE says so.
--
-- ROLLBACK: the file of the same name in supabase/rollbacks/ (.rollback.sql)
-- (the active-only policy and function body, verbatim).
-- Roll back 20261202140000 (Q6 teammate-round reads) first: the rollback
-- refuses while golf_teammate_round_totals exists.
--
-- noqa: disable=LT05
-- VERIFY: select 1 from pg_policies where schemaname = 'public' and tablename = 'golf_round_stats_cache' and policyname = 'Coaches can view team round stats' and cmd = 'SELECT' and position('inactive' in qual) > 0;
-- VERIFY: select 1 from pg_policies where schemaname = 'public' and tablename = 'golf_round_stats_cache' and policyname = 'Coaches can view team round stats' and cmd = 'SELECT' and position('golf_readable_round_ids' in qual) > 0;
-- VERIFY: select 1 where position('inactive' in (select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'verify_coach_owns_player')) > 0;
-- VERIFY: select 1 from pg_policies where schemaname = 'public' and tablename = 'golf_rounds' and policyname = 'golf_rounds_select_coach_member_no_team' and cmd = 'SELECT';
-- VERIFY: select 1 where (select count(*) from pg_policies where schemaname = 'public' and policyname like 'golf\_%\_update\_no\_team\_owner\_only' and permissive = 'RESTRICTIVE' and cmd = 'UPDATE') = 3;
-- VERIFY: select 1 where position('team_id IS NULL' in (select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'golf_readable_round_ids')) > 0;
-- noqa: enable=LT05

SET LOCAL lock_timeout = '3s';

-- 1. Active members as live; inactive members only for rounds the coach can
-- already read (a moved-on member's new-team rounds stay out).
ALTER POLICY "Coaches can view team round stats"
ON public.golf_round_stats_cache
USING (
    player_id IN (
        SELECT gtm.player_id
        FROM public.golf_team_members AS gtm
        WHERE
            gtm.status = 'active'::public.team_member_status
            AND public.is_golf_team_coach(gtm.team_id)
    )
    OR (
        player_id IN (
            SELECT gtm.player_id
            FROM public.golf_team_members AS gtm
            WHERE
                gtm.status = 'inactive'::public.team_member_status
                AND public.is_golf_team_coach(gtm.team_id)
        )
        AND round_id IN (SELECT public.golf_readable_round_ids())
    )
);

-- noqa: disable=all
CREATE OR REPLACE FUNCTION "public"."verify_coach_owns_player"(
    "p_player_id" "uuid", "p_user_id" "uuid"
) RETURNS boolean
    -- search_path is pinned just below (public, pg_temp), as the live function has it.
    -- nosemgrep: helmv3-security-definer-without-search-path
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.golf_team_members gtm
    JOIN public.golf_team_coach_staff gtcs ON gtcs.team_id = gtm.team_id
    JOIN public.golf_coaches gc ON gc.id = gtcs.coach_id
    WHERE gtm.player_id = p_player_id
      AND gtm.status IN ('active'::team_member_status,
                         'inactive'::team_member_status)
      AND gc.user_id = p_user_id
  );
END
$$;
-- noqa: enable=all

-- 3a. A coach reads a member's no-team rounds (owner decision, 2 Dec 2026).
DROP POLICY IF EXISTS "golf_rounds_select_coach_member_no_team"
ON public.golf_rounds;
CREATE POLICY "golf_rounds_select_coach_member_no_team"
ON public.golf_rounds
FOR SELECT
TO authenticated
USING (
    team_id IS NULL
    AND player_id IN (
        SELECT gtm.player_id
        FROM public.golf_team_members AS gtm
        WHERE
            gtm.status IN (
                'active'::public.team_member_status,
                'inactive'::public.team_member_status
            )
            AND public.is_golf_team_coach(gtm.team_id)
    )
);

COMMENT ON POLICY "golf_rounds_select_coach_member_no_team"
ON public.golf_rounds
IS 'A coach reads the rounds an active or inactive member of a team they staff logged with no team (team_id IS NULL). Rounds on another team stay with that team''s coaches. Owner decision 2026-12-02 (stats audit S2).';

-- 3c. Reads only. The coach branches of golf_rounds_update_team, golf_holes_update and golf_shots_update already
-- match a member's rounds whatever their team; until 3a/3b only the SELECT denial kept a coach from updating a
-- no-team round (and from moving it onto their team). These RESTRICTIVE policies keep that: a round with no
-- team, its holes and its shots are updated by their own player (or an admin) only, exactly as before this file.
DO $pol$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'golf_rounds'
            AND policyname = 'golf_rounds_update_no_team_owner_only'
    ) THEN
        CREATE POLICY "golf_rounds_update_no_team_owner_only"
        ON public.golf_rounds
        AS RESTRICTIVE
        FOR UPDATE
        TO authenticated
        USING (
            team_id IS NOT NULL
            OR player_id IN (
                SELECT gp.id
                FROM public.golf_players AS gp
                WHERE gp.user_id = (SELECT auth.uid())
            )
            OR (SELECT public.is_admin())
        );
    END IF;
END
$pol$;

DO $pol$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'golf_holes'
            AND policyname = 'golf_holes_update_no_team_owner_only'
    ) THEN
        CREATE POLICY "golf_holes_update_no_team_owner_only"
        ON public.golf_holes
        AS RESTRICTIVE
        FOR UPDATE
        TO authenticated
        USING (
            NOT EXISTS (
                SELECT 1
                FROM public.golf_rounds AS gr
                WHERE
                    gr.id = golf_holes.round_id
                    AND gr.team_id IS NULL
                    AND NOT EXISTS (
                        SELECT 1
                        FROM public.golf_players AS gp
                        WHERE gp.id = gr.player_id AND gp.user_id = (SELECT auth.uid())
                    )
            )
            OR (SELECT public.is_admin())
        );
    END IF;
END
$pol$;

DO $pol$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'public' AND tablename = 'golf_shots'
            AND policyname = 'golf_shots_update_no_team_owner_only'
    ) THEN
        CREATE POLICY "golf_shots_update_no_team_owner_only"
        ON public.golf_shots
        AS RESTRICTIVE
        FOR UPDATE
        TO authenticated
        USING (
            NOT EXISTS (
                SELECT 1
                FROM public.golf_rounds AS gr
                WHERE
                    gr.id = golf_shots.round_id
                    AND gr.team_id IS NULL
                    AND NOT EXISTS (
                        SELECT 1
                        FROM public.golf_players AS gp
                        WHERE gp.id = gr.player_id AND gp.user_id = (SELECT auth.uid())
                    )
            )
            OR (SELECT public.is_admin())
        );
    END IF;
END
$pol$;

-- 3b. The holes and shots of those rounds (golf_holes_select, golf_shots_select).
-- If 20261202140000 (Q6) is applied, its golf_readable_round_ids already has
-- this coach no-team branch and no teammate branch: leave it alone, or this
-- would put the teammate branch back.
-- noqa: disable=all
DO $fix$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'golf_teammate_round_totals'
    ) THEN
        RAISE NOTICE '120200: 20261202140000 is applied; golf_readable_round_ids is left as it defines it (coach no-team branch already there).';
        RETURN;
    END IF;
    EXECUTE $def$
CREATE OR REPLACE FUNCTION "public"."golf_readable_round_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
  SELECT gr.id
  FROM public.golf_rounds gr
  WHERE gr.player_id IN (
          SELECT gp.id
          FROM public.golf_players gp
          WHERE gp.user_id = (SELECT auth.uid())
        )
     OR gr.team_id IN (
          SELECT gtcs.team_id
          FROM public.golf_team_coach_staff gtcs
          JOIN public.golf_coaches gc ON gc.id = gtcs.coach_id
          WHERE gc.user_id = (SELECT auth.uid())
        )
     OR gr.team_id IN (
          SELECT gtm.team_id
          FROM public.golf_team_members gtm
          JOIN public.golf_players gp ON gp.id = gtm.player_id
          WHERE gp.user_id = (SELECT auth.uid())
            AND gtm.status = 'active'::public.team_member_status
        )
     OR (gr.team_id IS NULL
         AND gr.player_id IN (
          SELECT gtm.player_id
          FROM public.golf_team_members gtm
          JOIN public.golf_team_coach_staff gtcs ON gtcs.team_id = gtm.team_id
          JOIN public.golf_coaches gc ON gc.id = gtcs.coach_id
          WHERE gc.user_id = (SELECT auth.uid())
            AND gtm.status IN ('active'::public.team_member_status,
                               'inactive'::public.team_member_status)
        ));
$$;
$def$;
END
$fix$;
-- noqa: enable=all
