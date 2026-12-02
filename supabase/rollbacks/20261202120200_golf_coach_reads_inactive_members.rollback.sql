-- Rollback for 20261202120200_golf_coach_reads_inactive_members.sql: the coach
-- round-stats SELECT policy and verify_coach_owns_player read active members only
-- again (the bodies supabase/schemas carried before it, verbatim). A coach then
-- gets empty hole-level figures for an inactive member again.

SET LOCAL lock_timeout = '3s';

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
