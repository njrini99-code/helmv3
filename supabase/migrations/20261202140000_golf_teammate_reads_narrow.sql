-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Teammates read only score and rank from each other's rounds (owner decision
-- Q6, 2 Dec 2026; stats audit 2026-12-02 P2 item 6, qualifiers audit
-- 2026-12-01 bug 12). Players may be minors.
--
-- ORDER (both are hard requirements):
--   1. The app built from this PR deploys FIRST. Until then the Qualifiers
--      board and a player's Tournaments event read teammates' rounds straight
--      from golf_rounds; once this file is applied those reads return only the
--      player's own rows. The new app reads through the two functions below
--      and falls back to the table only while they do not exist (PGRST202 or
--      42883).
--   2. 20261202120200_golf_coach_reads_inactive_members.sql (held, PR #2719)
--      is applied BEFORE this file. (Section 0 below makes this file safe even
--      if it is not: it installs 120200's three no-team UPDATE policies when
--      they are missing, and 120200 then fails loudly instead of undoing
--      this.) This file rewrites golf_readable_round_ids
--      with 120200's coach no-team branch (owner decision S2) kept and the
--      teammate branch removed. Applied before 120200, that branch would let a
--      coach read AND (without 120200's restrictive UPDATE policies) edit the
--      holes and shots of a member's no-team round. Applied after it, 120200's
--      own CREATE OR REPLACE would put the teammate branch back.
--
-- WHAT IS WRONG TODAY. Any active member of a team reads, through RLS:
--   * every golf_rounds row on that team: scores, strokes gained, notes,
--     ai_recap (policy golf_rounds_select, branch is_golf_team_player);
--   * the holes and shots of those rounds (golf_holes_select and
--     golf_shots_select read golf_readable_round_ids(), whose third branch is
--     the same teammate rule);
--   * each teammate's golf_player_stats_cache row (policy "Players can view
--     teammates stats cache"), and the same row's summary through
--     get_player_stats_summary (its user_is_teammate_of_golf_player branch).
-- The screens show a teammate only a score and a place.
--
-- WHAT CHANGES.
--   1. New: golf_qualifier_board_rounds(uuid[]) - the Qualifiers board's round
--      columns (round id, qualifier, player, round number, total, to par, date,
--      course, holes played, status, created) of completed non-test rounds in
--      the given qualifiers. No per-hole scores: the board opens a scorecard
--      only for the player's own rounds (a coach reads the table).
--   2. New: golf_teammate_round_totals(uuid[]) - id, player, status and total
--      of the given rounds (a player's Tournaments event: whether a teammate's
--      score counted).
--      Both: SECURITY DEFINER, search_path '', at most 200 ids per call
--      (chunkIds' size), and only rows the caller could read before this file
--      as a player: their own rounds, or a round whose team_id is a team they
--      are an ACTIVE member of. No notes, AI recap, strokes gained, putts,
--      greens, holes or shots. authenticated only.
--   3. golf_rounds_select loses its teammate branch. The player keeps their
--      own rows (branch 1); coaches keep theirs (branch 2, and the policies
--      golf_rounds_select_team, golf_rounds_select_coach_member_no_team and
--      admin_read_all are not touched).
--   4. golf_readable_round_ids() loses its teammate branch (so golf_holes and
--      golf_shots do, and golf_shot_detail_round_ids with them). Own, coached
--      team and the coach no-team branch of 120200 (S2) stay verbatim.
--   5. golf_player_stats_cache: DROP POLICY "Players can view teammates stats
--      cache". Own and coach policies are not touched.
--   6. get_player_stats_summary(uuid) loses its teammate branch. Its app
--      callers already allow only the player or their coach
--      (src/app/golf/actions/stats.ts, verifyPlayerOwnershipOrCoach).
--
-- NOT CHANGED, on purpose: get_qualifier_leaderboard (totals and best score
-- per entrant: score and rank), golf_qualifier_entries and
-- golf_tournament_player_rounds team reads (stored totals and places),
-- golf_round_live_select_team (a practice round its player chose to share
-- with the team), putt/approach-miss details (already own or coach only).
--
-- ROLLBACK: supabase/rollbacks/ (.rollback.sql of the same name)
-- (the policy, function bodies and stats-cache policy as they stand after
-- 120200, verbatim; the two new functions dropped).
--
-- noqa: disable=LT05
-- VERIFY: select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'golf_qualifier_board_rounds' and p.prosecdef and p.proconfig @> array['search_path=""'];
-- VERIFY: select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'golf_teammate_round_totals' and p.prosecdef and p.proconfig @> array['search_path=""'];
-- VERIFY: select 1 from pg_policies where schemaname = 'public' and tablename = 'golf_rounds' and policyname = 'golf_rounds_select' and position('is_golf_team_player' in qual) = 0 and position('is_golf_team_coach' in qual) > 0;
-- VERIFY: select 1 where (select count(*) from pg_policies where schemaname = 'public' and tablename = 'golf_player_stats_cache' and policyname = 'Players can view teammates stats cache') = 0;
-- VERIFY: select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'golf_readable_round_ids' and position('team_id IS NULL' in p.prosrc) > 0 and position('gtm.status = ''active''' in p.prosrc) = 0;
-- VERIFY: select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'get_player_stats_summary' and position('user_is_teammate_of_golf_player' in p.prosrc) = 0;
-- VERIFY: select 1 where not has_function_privilege('anon', 'public.golf_qualifier_board_rounds(uuid[])', 'execute') and not has_function_privilege('anon', 'public.golf_teammate_round_totals(uuid[])', 'execute');
-- noqa: enable=LT05

SET LOCAL lock_timeout = '3s';

-- 0. The no-team coach branch below (S2) lets a coach READ a member's no-team
-- holes and shots; what keeps them from EDITING those is 120200's three
-- RESTRICTIVE UPDATE policies (golf_*_update_no_team_owner_only), because the
-- coach branches of golf_holes_update and golf_shots_update match a member's
-- rounds whatever their team. If 120200 has not been applied, install the same
-- three policies here, verbatim, so this file is never what opens that write.
-- With 120200 applied first (the intended order) this block does nothing. If
-- 120200 is applied AFTER this file its CREATE POLICY fails on the name, so its
-- transaction rolls back whole and it cannot put the teammate branch back
-- (drop the three policies here first, then apply it, and re-apply this file).
-- noqa: disable=all
DO $guard$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'golf_rounds'
      AND policyname = 'golf_rounds_update_no_team_owner_only'
  ) THEN
    EXECUTE $q$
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
      )$q$;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'golf_holes'
      AND policyname = 'golf_holes_update_no_team_owner_only'
  ) THEN
    EXECUTE $q$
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
                      WHERE
                          gp.id = gr.player_id
                          AND gp.user_id = (SELECT auth.uid())
                  )
          )
          OR (SELECT public.is_admin())
      )$q$;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'golf_shots'
      AND policyname = 'golf_shots_update_no_team_owner_only'
  ) THEN
    EXECUTE $q$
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
                      WHERE
                          gp.id = gr.player_id
                          AND gp.user_id = (SELECT auth.uid())
                  )
          )
          OR (SELECT public.is_admin())
      )$q$;
  END IF;
END
$guard$;
-- noqa: enable=all

-- 1. The Qualifiers board's rounds (score and place columns only).
-- noqa: disable=all
CREATE OR REPLACE FUNCTION public.golf_qualifier_board_rounds(p_qualifier_ids uuid[])
RETURNS TABLE (
  id uuid,
  qualifier_id uuid,
  player_id uuid,
  qualifier_round_number integer,
  total_score integer,
  score_to_par integer,
  round_date date,
  course_name text,
  holes_played integer,
  status text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
BEGIN
  IF p_qualifier_ids IS NULL OR cardinality(p_qualifier_ids) = 0 THEN
    RETURN;
  END IF;
  IF cardinality(p_qualifier_ids) > 200 THEN
    RAISE EXCEPTION 'golf_qualifier_board_rounds: at most 200 qualifier ids per call'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT gr.id, gr.qualifier_id, gr.player_id, gr.qualifier_round_number,
         gr.total_score, gr.score_to_par, gr.round_date, gr.course_name,
         gr.holes_played, gr.status, gr.created_at
  FROM public.golf_rounds AS gr
  WHERE gr.qualifier_id = ANY (p_qualifier_ids)
    AND gr.status = 'completed'
    AND gr.is_test = false
    AND (
      gr.player_id IN (
        SELECT gp.id
        FROM public.golf_players AS gp
        WHERE gp.user_id = (SELECT auth.uid())
      )
      OR gr.team_id IN (
        SELECT gtm.team_id
        FROM public.golf_team_members AS gtm
        JOIN public.golf_players AS gp ON gp.id = gtm.player_id
        WHERE gp.user_id = (SELECT auth.uid())
          AND gtm.status = 'active'::public.team_member_status
      )
    );
END
$$;

COMMENT ON FUNCTION public.golf_qualifier_board_rounds(uuid[])
IS 'Qualifiers board: completed, non-test rounds of the given qualifiers (at most 200 ids), score and place columns only (no notes, AI recap, strokes gained or holes). Rows: the caller''s own rounds and rounds on a team they are an active member of. Owner decision Q6 (2026-12-02): teammates see score and rank only. Coaches read golf_rounds directly.';
-- noqa: enable=all

-- 2. Teammates' round totals (a player's Tournaments event).
-- noqa: disable=all
CREATE OR REPLACE FUNCTION public.golf_teammate_round_totals(p_round_ids uuid[])
RETURNS TABLE (
  id uuid,
  player_id uuid,
  status text,
  total_score integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
BEGIN
  IF p_round_ids IS NULL OR cardinality(p_round_ids) = 0 THEN
    RETURN;
  END IF;
  IF cardinality(p_round_ids) > 200 THEN
    RAISE EXCEPTION 'golf_teammate_round_totals: at most 200 round ids per call'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT gr.id, gr.player_id, gr.status, gr.total_score
  FROM public.golf_rounds AS gr
  WHERE gr.id = ANY (p_round_ids)
    AND (
      gr.player_id IN (
        SELECT gp.id
        FROM public.golf_players AS gp
        WHERE gp.user_id = (SELECT auth.uid())
      )
      OR gr.team_id IN (
        SELECT gtm.team_id
        FROM public.golf_team_members AS gtm
        JOIN public.golf_players AS gp ON gp.id = gtm.player_id
        WHERE gp.user_id = (SELECT auth.uid())
          AND gtm.status = 'active'::public.team_member_status
      )
    );
END
$$;

COMMENT ON FUNCTION public.golf_teammate_round_totals(uuid[])
IS 'Id, player, status and total of the given rounds (at most 200 ids): the caller''s own and those on a team they are an active member of. No other column. Owner decision Q6 (2026-12-02): teammates see score and rank only.';

REVOKE ALL ON FUNCTION public.golf_qualifier_board_rounds(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.golf_qualifier_board_rounds(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.golf_qualifier_board_rounds(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_qualifier_board_rounds(uuid[]) TO service_role;

REVOKE ALL ON FUNCTION public.golf_teammate_round_totals(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.golf_teammate_round_totals(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.golf_teammate_round_totals(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_teammate_round_totals(uuid[]) TO service_role;
-- noqa: enable=all

-- 3. golf_rounds: the player keeps their own rows, coaches keep theirs.
ALTER POLICY "golf_rounds_select"
ON public.golf_rounds
USING (
    EXISTS (
        SELECT 1
        FROM public.golf_players
        WHERE
            golf_players.id = golf_rounds.player_id
            AND golf_players.user_id = (SELECT auth.uid())
    )
    OR (team_id IS NOT NULL AND public.is_golf_team_coach(team_id))
);

-- 4. Holes and shots follow golf_rounds: 120200's body (S2 kept) without the
-- teammate branch.
-- noqa: disable=all
CREATE OR REPLACE FUNCTION "public"."golf_readable_round_ids"() RETURNS SETOF "uuid"
    -- search_path is pinned just below, as the live function has it.
    -- nosemgrep: helmv3-security-definer-without-search-path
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
-- noqa: enable=all

-- 5. A player reads their own stats-cache row only (coaches keep theirs).
DROP POLICY IF EXISTS "Players can view teammates stats cache"
ON public.golf_player_stats_cache;

-- 6. The stats summary RPC: the player or their coach.
-- noqa: disable=all
CREATE OR REPLACE FUNCTION "public"."get_player_stats_summary"("p_player_id" "uuid") RETURNS TABLE("scoring_average" numeric, "rounds_played" integer, "best_round" integer, "worst_round" integer, "last_5_average" numeric, "last_10_average" numeric, "improvement_trend" numeric, "trend_direction" "text", "gir_percentage" numeric, "fairway_percentage" numeric, "putts_per_round" numeric, "scrambling_percentage" numeric, "is_stale" boolean, "last_updated" timestamp with time zone)
    -- search_path is pinned just below, as the live function has it.
    -- nosemgrep: helmv3-security-definer-without-search-path
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Parameter is genuine (a coach reads a player's summary), so it is gated
  -- rather than ignored (#1268). Teammates are not admitted (owner decision
  -- Q6, 2026-12-02: a teammate sees score and rank only).
  IF NOT (
       p_player_id IN (SELECT gp.id FROM golf_players gp WHERE gp.user_id = (SELECT auth.uid()))
    OR public.user_is_coach_of_golf_player(p_player_id)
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
-- noqa: enable=all
