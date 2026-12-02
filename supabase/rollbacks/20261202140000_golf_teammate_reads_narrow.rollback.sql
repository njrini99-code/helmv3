-- Rollback for 20261202140000_golf_teammate_reads_narrow.sql: teammates read
-- each other's full rounds, holes, shots and stats-cache rows again (the policy
-- and function bodies as they stand after 20261202120200, verbatim).
-- golf_readable_round_ids keeps 120200's coach no-team branch (S2); if 120200
-- itself is rolled back too, run its rollback AFTER this one.
-- The two board functions are dropped last; the app built with them reads
-- PGRST202 as "not there" and reads golf_rounds directly, which this rollback
-- opens to teammates again, so no deploy is needed.

SET LOCAL lock_timeout = '3s';

ALTER POLICY "golf_rounds_select" ON "public"."golf_rounds"
  USING (((EXISTS ( SELECT 1
   FROM "public"."golf_players"
  WHERE (("golf_players"."id" = "golf_rounds"."player_id") AND ("golf_players"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))) OR (("team_id" IS NOT NULL) AND "public"."is_golf_team_coach"("team_id")) OR (("team_id" IS NOT NULL) AND "public"."is_golf_team_player"("team_id"))));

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

DROP POLICY IF EXISTS "Players can view teammates stats cache" ON "public"."golf_player_stats_cache";
CREATE POLICY "Players can view teammates stats cache" ON "public"."golf_player_stats_cache" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM (("public"."golf_team_members" "me"
     JOIN "public"."golf_team_members" "teammate" ON (("teammate"."team_id" = "me"."team_id")))
     JOIN "public"."golf_players" "gp" ON (("gp"."id" = "me"."player_id")))
  WHERE (("gp"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("me"."status" = 'active'::"public"."team_member_status") AND ("teammate"."status" = 'active'::"public"."team_member_status") AND ("teammate"."player_id" = "golf_player_stats_cache"."player_id")))));

CREATE OR REPLACE FUNCTION "public"."get_player_stats_summary"("p_player_id" "uuid") RETURNS TABLE("scoring_average" numeric, "rounds_played" integer, "best_round" integer, "worst_round" integer, "last_5_average" numeric, "last_10_average" numeric, "improvement_trend" numeric, "trend_direction" "text", "gir_percentage" numeric, "fairway_percentage" numeric, "putts_per_round" numeric, "scrambling_percentage" numeric, "is_stale" boolean, "last_updated" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Parameter is genuine (a coach reads a player's summary), so it is gated
  -- rather than ignored (#1268).
  IF NOT (
       p_player_id IN (SELECT gp.id FROM golf_players gp WHERE gp.user_id = (SELECT auth.uid()))
    OR public.user_is_coach_of_golf_player(p_player_id)
    OR public.user_is_teammate_of_golf_player(p_player_id)
  ) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    psc.scoring_average,
    psc.rounds_played,
    psc.best_round,
    psc.worst_round,
    psc.last_5_average,
    psc.last_10_average,
    psc.improvement_trend,
    psc.trend_direction,
    psc.gir_percentage,
    psc.driving_accuracy_percentage AS fairway_percentage,
    psc.putts_per_round,
    psc.scrambling_percentage,
    psc.is_stale,
    psc.updated_at AS last_updated
  FROM golf_player_stats_cache psc
  WHERE psc.player_id = p_player_id;
END;
$$;

DROP FUNCTION IF EXISTS public.golf_teammate_round_totals(uuid[]);
DROP FUNCTION IF EXISTS public.golf_qualifier_board_rounds(uuid[]);
