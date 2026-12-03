-- Rollback for 20261202120200_golf_coach_reads_inactive_members.sql: the coach
-- round-stats SELECT policy and verify_coach_owns_player read active members only
-- again (the bodies supabase/schemas carried before it, verbatim). A coach then
-- gets empty hole-level figures for an inactive member again, and no longer
-- reads a member's no-team rounds (change 3: the policy is dropped and
-- golf_readable_round_ids is put back to its three branches, verbatim).
--
-- ORDER: roll back 20261202140000 (the Q6 teammate-round reads) FIRST. This
-- file puts golf_readable_round_ids back with its teammate branch, and the
-- guard below refuses while golf_teammate_round_totals exists, so teammates'
-- holes and shots (players may be minors) are never opened to players.

SET LOCAL lock_timeout = '3s';

DO $guard$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'golf_teammate_round_totals'
  ) THEN
    RAISE EXCEPTION
      'rollback 20261202120200: roll back 20261202140000 first (golf_teammate_round_totals exists); this file would reopen teammates'' holes and shots to players.';
  END IF;
END
$guard$;

ALTER POLICY "Coaches can view team round stats" ON "public"."golf_round_stats_cache"
  USING (("player_id" IN ( SELECT "gtm"."player_id"
   FROM "public"."golf_team_members" "gtm"
  WHERE (("gtm"."status" = 'active'::"public"."team_member_status") AND "public"."is_golf_team_coach"("gtm"."team_id")))));

CREATE OR REPLACE FUNCTION "public"."verify_coach_owns_player"("p_player_id" "uuid", "p_user_id" "uuid") RETURNS boolean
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
      AND gtm.status = 'active'::team_member_status
      AND gc.user_id = p_user_id
  );
END
$$;

DROP POLICY IF EXISTS "golf_rounds_select_coach_member_no_team" ON "public"."golf_rounds";
DROP POLICY IF EXISTS "golf_rounds_update_no_team_owner_only" ON "public"."golf_rounds";
DROP POLICY IF EXISTS "golf_holes_update_no_team_owner_only" ON "public"."golf_holes";
DROP POLICY IF EXISTS "golf_shots_update_no_team_owner_only" ON "public"."golf_shots";

CREATE OR REPLACE FUNCTION "public"."golf_readable_round_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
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
        );
$$;
