-- Strokes gained: a tee shot on a par 3 is an Approach shot, not Off the tee
-- (stats audit 2026-12-02, S4).
-- STATUS: WRITTEN — HOLD — NOT APPLIED. Owner decides: it changes historical
-- strokes gained numbers (supabase/migrations/HELD.md).
--
-- WHAT IS WRONG TODAY. Both SG functions class a shot by its shot_type, and
-- shot_type 'tee' is always 'off_tee'. On a par 3 the tee shot is the shot to
-- the green: Broadie's definition, the TypeScript engine
-- (getStrokesGainedCategory in src/lib/utils/golf-stats-calculator-shots.ts:
-- `par === 3 ? 'approach' : 'tee'`) and both functions' own PENALTY branch
-- (`CASE WHEN par=3 THEN 'approach' ELSE 'off_tee' END`) all say Approach. So
-- stored strokes gained inflates Off the tee and deflates Approach by every
-- par-3 tee shot, and the stored figures disagree with the app's own engine.
--
-- WHAT CHANGES. One line in each function, mirroring the penalty branch:
--   WHEN shot_type='tee' THEN (CASE WHEN par=3 THEN 'approach' ELSE 'off_tee' END)
-- Everything else is the live body byte for byte (20261023170000, the bodies
-- supabase/schemas/functions/public.sql held before this change). Signature,
-- language, SECURITY attribute, search_path and owner are unchanged, and
-- CREATE OR REPLACE keeps the grants:
--   recalculate_round_strokes_gained(uuid)  INVOKER, search_path public, pg_temp
--   calculate_round_strokes_gained(uuid)    SECURITY DEFINER, search_path public
-- The round total does not move: a shot's strokes gained is the same number,
-- only the category it is added to changes (Off the tee to Approach).
--
-- GUARD. The DO block refuses unless each live body is the known one (prosrc
-- md5 of the 20261023170000 body, which public.sql carries) or already this
-- file's (a second apply is a no-op).
--
-- NO BACKFILL HERE. Stored figures change only when a round is recalculated
-- (a shot edit, a round completion, the recompute). The recompute is its own
-- held file, 20261202120100_golf_sg_par3_recompute.sql, with a dry-run count;
-- apply it after this one, on the owner's go.
--
-- ROLLBACK: supabase/rollbacks/20261202120000_golf_sg_par3_tee_is_approach.rollback.sql
-- (the two previous bodies verbatim), then the recompute again if it was run.
--
-- noqa: disable=LT05
-- VERIFY: select 1 where md5((select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'recalculate_round_strokes_gained')) = '1b99083c3703be4733a86a5eb380fffa';
-- VERIFY: select 1 where md5((select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'calculate_round_strokes_gained')) = 'fc3b8074416a86d7d22ca123efacdce8';
-- noqa: enable=LT05

SET LOCAL lock_timeout = '3s';

DO $guard$
DECLARE
  v_src text;
BEGIN
  SELECT p.prosrc INTO v_src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'recalculate_round_strokes_gained';
  IF v_src IS NULL OR md5(v_src) NOT IN ('d15c80bf32435a26cbe6de38a2dee8d8', '1b99083c3703be4733a86a5eb380fffa') THEN
    RAISE EXCEPTION 'sg par-3 tee: live recalculate_round_strokes_gained is not the known body (md5 %). Rebase this file on the live body.', md5(v_src);
  END IF;
  SELECT p.prosrc INTO v_src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'calculate_round_strokes_gained';
  IF v_src IS NULL OR md5(v_src) NOT IN ('dba2b760d4d8d29bee7ed6a25c82db9f', 'fc3b8074416a86d7d22ca123efacdce8') THEN
    RAISE EXCEPTION 'sg par-3 tee: live calculate_round_strokes_gained is not the known body (md5 %). Rebase this file on the live body.', md5(v_src);
  END IF;
END
$guard$;

CREATE OR REPLACE FUNCTION "public"."recalculate_round_strokes_gained"("p_round_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_player_id UUID; v_is_test BOOLEAN; v_shot_count INTEGER;
  v_sg_off_tee NUMERIC := 0; v_sg_approach NUMERIC := 0; v_sg_around NUMERIC := 0;
  v_sg_putting NUMERIC := 0; v_sg_total NUMERIC := 0;
  v_scale NUMERIC := 1.0;
BEGIN
  PERFORM set_config('helm.golf_lifecycle_write', 'stats_cache', true);
  SELECT player_id, is_test INTO v_player_id, v_is_test FROM golf_rounds WHERE id = p_round_id;
  IF NOT FOUND THEN RETURN; END IF;

  -- A test (QA / demo) round carries no strokes gained: NULL keeps it out of
  -- the player cache and Standing, which aggregate only non-null SG.
  IF v_is_test THEN
    UPDATE golf_round_stats_cache SET strokes_gained_total=NULL, strokes_gained_tee=NULL,
      strokes_gained_approach=NULL, strokes_gained_around_green=NULL,
      strokes_gained_putting=NULL, updated_at=now()
    WHERE round_id=p_round_id AND (
      strokes_gained_total IS NOT NULL OR strokes_gained_tee IS NOT NULL
      OR strokes_gained_approach IS NOT NULL OR strokes_gained_around_green IS NOT NULL
      OR strokes_gained_putting IS NOT NULL);
    UPDATE golf_rounds SET strokes_gained_total=NULL, strokes_gained_tee=NULL,
      strokes_gained_approach=NULL, strokes_gained_around_green=NULL, strokes_gained_putting=NULL
    WHERE id=p_round_id AND (
      strokes_gained_total IS NOT NULL OR strokes_gained_tee IS NOT NULL
      OR strokes_gained_approach IS NOT NULL OR strokes_gained_around_green IS NOT NULL
      OR strokes_gained_putting IS NOT NULL);
    RETURN;
  END IF;

  v_scale := sg_scale_for_player(v_player_id);

  SELECT COUNT(*) INTO v_shot_count FROM golf_shots gs
  WHERE gs.round_id = p_round_id AND gs.shot_type IS NOT NULL AND gs.lie_before IS NOT NULL
    AND gs.distance_to_hole_before IS NOT NULL AND gs.distance_to_hole_before > 0
    AND (gs.distance_to_hole_after IS NOT NULL OR gs.putt_made = TRUE OR gs.result IN ('holed','hole'));
  IF v_shot_count > 0 THEN
    WITH normalized AS (
      SELECT gs.shot_type, gs.shot_number, gh.par,
        -- the shot after one the player marked blocked (recovery tap) starts on
        -- Broadie's recovery curve (20261023170000)
        CASE WHEN gs.shot_type='putting' THEN 'green'
          WHEN COALESCE(rc.from_blocked, FALSE) AND sg_normalize_lie(gs.lie_before) IN ('rough','other') THEN 'recovery'
          ELSE sg_normalize_lie(gs.lie_before) END AS lie_before_norm,
        CASE WHEN gs.distance_unit_before='feet' THEN gs.distance_to_hole_before/3.0 ELSE gs.distance_to_hole_before END AS dist_before_yards,
        (gs.putt_made=TRUE OR gs.result IN ('holed','hole')) AS is_holed,
        -- a shot ends where the next non-penalty shot starts; its own recorded
        -- end only for the last shot of the hole (20260928160000)
        CASE WHEN gs.putt_made=TRUE OR gs.result IN ('holed','hole') THEN 0
          WHEN nx.distance_to_hole_before IS NOT NULL THEN
            CASE WHEN nx.distance_unit_before='feet' THEN nx.distance_to_hole_before/3.0 ELSE nx.distance_to_hole_before END
          WHEN gs.distance_to_hole_after IS NOT NULL THEN
            CASE WHEN gs.distance_unit_after='feet' THEN gs.distance_to_hole_after/3.0 ELSE gs.distance_to_hole_after END
          ELSE 0 END AS dist_after_yards,
        CASE WHEN gs.putt_made=TRUE OR gs.result IN ('holed','hole') THEN 'green'
          WHEN nx.distance_to_hole_before IS NOT NULL THEN
            CASE WHEN nx.shot_type='putting' THEN 'green'
              WHEN gs.lie_after_recovery IS TRUE AND NOT COALESCE(gs.is_penalty, FALSE)
                   AND sg_normalize_lie(nx.lie_before) IN ('rough','other')
                   AND NOT EXISTS (SELECT 1 FROM golf_shots pm WHERE pm.hole_id = gs.hole_id
                     AND pm.shot_number > gs.shot_number AND pm.shot_number < nx.shot_number
                     AND COALESCE(pm.is_penalty, FALSE)) THEN 'recovery'
              ELSE sg_normalize_lie(nx.lie_before) END
          WHEN gs.lie_after IS NOT NULL THEN
            CASE WHEN gs.lie_after_recovery IS TRUE AND NOT COALESCE(gs.is_penalty, FALSE)
                 AND sg_normalize_lie(gs.lie_after) IN ('rough','other') THEN 'recovery'
            ELSE sg_normalize_lie(gs.lie_after) END
          ELSE NULL END AS lie_after_norm,
        COALESCE(gs.is_penalty,FALSE) AS is_penalty,
        org.has_origin AS org_found, org.lie_norm AS org_lie_norm, org.dist_yards AS org_dist_yards
      FROM golf_shots gs JOIN golf_holes gh ON gh.id=gs.hole_id
      LEFT JOIN LATERAL (
        SELECT n.shot_number, n.shot_type, n.lie_before, n.distance_to_hole_before, n.distance_unit_before
        FROM golf_shots n
        WHERE n.hole_id = gs.hole_id AND n.shot_number > gs.shot_number
          AND NOT COALESCE(n.is_penalty, FALSE)
          AND n.distance_to_hole_before IS NOT NULL AND n.distance_to_hole_before > 0
          AND (n.lie_before IS NOT NULL OR n.shot_type = 'putting')
        ORDER BY n.shot_number, n.id
        LIMIT 1
      ) nx ON TRUE
      -- recovery tap: this shot is the next shot (same rule as nx) of a
      -- non-penalty shot the player marked blocked (golf_shots.lie_after_recovery)
      LEFT JOIN LATERAL (
        SELECT TRUE AS from_blocked
        FROM golf_shots p
        WHERE NOT COALESCE(gs.is_penalty, FALSE)
          AND gs.distance_to_hole_before > 0 AND (gs.lie_before IS NOT NULL OR gs.shot_type = 'putting')
          AND p.hole_id = gs.hole_id AND p.shot_number < gs.shot_number
          AND p.lie_after_recovery IS TRUE AND NOT COALESCE(p.is_penalty, FALSE)
          AND NOT EXISTS (
            SELECT 1 FROM golf_shots m
            WHERE m.hole_id = gs.hole_id AND m.shot_number > p.shot_number AND m.shot_number < gs.shot_number
              AND (COALESCE(m.is_penalty, FALSE) OR (
                m.distance_to_hole_before IS NOT NULL AND m.distance_to_hole_before > 0
                AND (m.lie_before IS NOT NULL OR m.shot_type = 'putting'))))
        LIMIT 1
      ) rc ON TRUE
      -- where a penalty was earned: the nearest preceding non-penalty shot, else
      -- the nearest following one (TS resolvePenaltyOrigin); no row for a shot
      LEFT JOIN LATERAL (
        SELECT TRUE AS has_origin,
          CASE WHEN o.shot_type='putting' THEN 'green' ELSE sg_normalize_lie(o.lie_before) END AS lie_norm,
          CASE WHEN o.distance_to_hole_before IS NULL THEN NULL
               WHEN o.distance_unit_before='feet' THEN o.distance_to_hole_before/3.0
               ELSE o.distance_to_hole_before END AS dist_yards
        FROM golf_shots o
        WHERE COALESCE(gs.is_penalty, FALSE)
          AND o.hole_id = gs.hole_id AND o.shot_number <> gs.shot_number
          AND NOT COALESCE(o.is_penalty, FALSE) AND COALESCE(o.shot_type, '') <> 'penalty'
        ORDER BY (o.shot_number < gs.shot_number) DESC,
                 CASE WHEN o.shot_number < gs.shot_number THEN -o.shot_number ELSE o.shot_number END, o.id
        LIMIT 1
      ) org ON TRUE
      WHERE gs.round_id=p_round_id
        AND (COALESCE(gs.is_penalty, FALSE)
             OR (gs.shot_type IS NOT NULL AND gs.distance_to_hole_before IS NOT NULL AND gs.distance_to_hole_before>0))
    ),
    attributed AS (
      SELECT normalized.*,
        CASE WHEN org_found THEN org_lie_norm ELSE lie_before_norm END AS pen_lie,
        CASE WHEN org_found THEN org_dist_yards ELSE dist_before_yards END AS pen_dist_yards
      FROM normalized
    ),
    categorized AS (
      SELECT CASE
               WHEN is_penalty THEN
                 CASE WHEN pen_lie='tee' THEN (CASE WHEN par=3 THEN 'approach' ELSE 'off_tee' END)
                      WHEN pen_lie='green' THEN 'around_green'
                      WHEN pen_dist_yards<=50 THEN 'around_green'
                      ELSE 'approach' END
               WHEN shot_type='putting' THEN 'putting'
               WHEN shot_type='tee' THEN (CASE WHEN par=3 THEN 'approach' ELSE 'off_tee' END)
               WHEN shot_type='around_green' THEN 'around_green'
               ELSE 'approach' END AS category,
        CASE WHEN is_penalty THEN 0 ELSE sg_expected_strokes(lie_before_norm,dist_before_yards,v_scale) END AS exp_before,
        CASE WHEN is_penalty THEN 0 WHEN is_holed THEN 0 WHEN dist_after_yards>0 THEN sg_expected_strokes(lie_after_norm,dist_after_yards,v_scale) ELSE 0 END AS exp_after,
        CASE WHEN is_penalty THEN TRUE ELSE (is_holed OR dist_after_yards>0) END AS has_after
      FROM attributed WHERE dist_before_yards>0 OR is_penalty
    )
    SELECT
      ROUND(COALESCE(SUM(CASE WHEN category='off_tee' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3),
      ROUND(COALESCE(SUM(CASE WHEN category='approach' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3),
      ROUND(COALESCE(SUM(CASE WHEN category='around_green' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3),
      ROUND(COALESCE(SUM(CASE WHEN category='putting' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3)
    INTO v_sg_off_tee, v_sg_approach, v_sg_around, v_sg_putting FROM categorized;
  ELSE
    SELECT sg_off_tee, sg_approach, sg_around_green, sg_putting
    INTO v_sg_off_tee, v_sg_approach, v_sg_around, v_sg_putting FROM sg_estimate_from_holes(p_round_id);
  END IF;
  v_sg_total := ROUND((COALESCE(v_sg_off_tee,0)+COALESCE(v_sg_approach,0)+COALESCE(v_sg_around,0)+COALESCE(v_sg_putting,0))::NUMERIC,3);
  INSERT INTO golf_round_stats_cache (id, round_id, player_id, strokes_gained_total, strokes_gained_tee, strokes_gained_approach, strokes_gained_around_green, strokes_gained_putting, created_at, updated_at)
  SELECT gen_random_uuid(), p_round_id, v_player_id, v_sg_total, v_sg_off_tee, v_sg_approach, v_sg_around, v_sg_putting, now(), now()
  WHERE NOT EXISTS (SELECT 1 FROM golf_round_stats_cache WHERE round_id=p_round_id);
  UPDATE golf_round_stats_cache SET strokes_gained_total=v_sg_total, strokes_gained_tee=v_sg_off_tee,
    strokes_gained_approach=v_sg_approach, strokes_gained_around_green=v_sg_around,
    strokes_gained_putting=v_sg_putting, updated_at=now() WHERE round_id=p_round_id;
  UPDATE golf_rounds SET strokes_gained_total=v_sg_total, strokes_gained_tee=v_sg_off_tee,
    strokes_gained_approach=v_sg_approach, strokes_gained_around_green=v_sg_around, strokes_gained_putting=v_sg_putting
  WHERE id=p_round_id AND (
    strokes_gained_total IS DISTINCT FROM v_sg_total OR strokes_gained_tee IS DISTINCT FROM v_sg_off_tee
    OR strokes_gained_approach IS DISTINCT FROM v_sg_approach OR strokes_gained_around_green IS DISTINCT FROM v_sg_around
    OR strokes_gained_putting IS DISTINCT FROM v_sg_putting);
END;
$$;

ALTER FUNCTION "public"."recalculate_round_strokes_gained"("p_round_id" "uuid") OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "public"."calculate_round_strokes_gained"("p_round_id" "uuid") RETURNS TABLE("sg_total" numeric, "sg_tee" numeric, "sg_approach" numeric, "sg_around_green" numeric, "sg_putting" numeric)
    -- search_path is pinned just below, as the live function has it.
    -- nosemgrep: helmv3-security-definer-without-search-path
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_off_tee NUMERIC := 0; v_approach NUMERIC := 0; v_around NUMERIC := 0; v_putting NUMERIC := 0;
  v_player_id UUID; v_scale NUMERIC := 1.0;
BEGIN
  SELECT player_id INTO v_player_id FROM golf_rounds WHERE id = p_round_id;
  v_scale := sg_scale_for_player(v_player_id);

  WITH normalized AS (
    SELECT gs.shot_type, gs.shot_number, gh.par,
      -- the shot after one the player marked blocked (recovery tap) starts on
      -- Broadie's recovery curve (20261023170000)
      CASE WHEN gs.shot_type='putting' THEN 'green'
        WHEN COALESCE(rc.from_blocked, FALSE) AND sg_normalize_lie(gs.lie_before) IN ('rough','other') THEN 'recovery'
        ELSE sg_normalize_lie(gs.lie_before) END AS lie_before_norm,
      CASE WHEN gs.distance_unit_before='feet' THEN gs.distance_to_hole_before/3.0 ELSE gs.distance_to_hole_before END AS dist_before_yards,
      (gs.putt_made=TRUE OR gs.result IN ('holed','hole')) AS is_holed,
      CASE WHEN gs.putt_made=TRUE OR gs.result IN ('holed','hole') THEN 0
        WHEN nx.distance_to_hole_before IS NOT NULL THEN
          CASE WHEN nx.distance_unit_before='feet' THEN nx.distance_to_hole_before/3.0 ELSE nx.distance_to_hole_before END
        WHEN gs.distance_to_hole_after IS NOT NULL THEN
          CASE WHEN gs.distance_unit_after='feet' THEN gs.distance_to_hole_after/3.0 ELSE gs.distance_to_hole_after END
        ELSE 0 END AS dist_after_yards,
      CASE WHEN gs.putt_made=TRUE OR gs.result IN ('holed','hole') THEN 'green'
        WHEN nx.distance_to_hole_before IS NOT NULL THEN
          CASE WHEN nx.shot_type='putting' THEN 'green'
            WHEN gs.lie_after_recovery IS TRUE AND NOT COALESCE(gs.is_penalty, FALSE)
                 AND sg_normalize_lie(nx.lie_before) IN ('rough','other')
                 AND NOT EXISTS (SELECT 1 FROM golf_shots pm WHERE pm.hole_id = gs.hole_id
                   AND pm.shot_number > gs.shot_number AND pm.shot_number < nx.shot_number
                   AND COALESCE(pm.is_penalty, FALSE)) THEN 'recovery'
            ELSE sg_normalize_lie(nx.lie_before) END
        WHEN gs.lie_after IS NOT NULL THEN
          CASE WHEN gs.lie_after_recovery IS TRUE AND NOT COALESCE(gs.is_penalty, FALSE)
               AND sg_normalize_lie(gs.lie_after) IN ('rough','other') THEN 'recovery'
          ELSE sg_normalize_lie(gs.lie_after) END
        ELSE NULL END AS lie_after_norm,
      COALESCE(gs.is_penalty,FALSE) AS is_penalty,
      org.has_origin AS org_found, org.lie_norm AS org_lie_norm, org.dist_yards AS org_dist_yards
    FROM golf_shots gs JOIN golf_holes gh ON gh.id=gs.hole_id
    LEFT JOIN LATERAL (
      SELECT n.shot_number, n.shot_type, n.lie_before, n.distance_to_hole_before, n.distance_unit_before
      FROM golf_shots n
      WHERE n.hole_id = gs.hole_id AND n.shot_number > gs.shot_number
        AND NOT COALESCE(n.is_penalty, FALSE)
        AND n.distance_to_hole_before IS NOT NULL AND n.distance_to_hole_before > 0
        AND (n.lie_before IS NOT NULL OR n.shot_type = 'putting')
      ORDER BY n.shot_number, n.id
      LIMIT 1
    ) nx ON TRUE
    -- recovery tap: this shot is the next shot (same rule as nx) of a
    -- non-penalty shot the player marked blocked (golf_shots.lie_after_recovery)
    LEFT JOIN LATERAL (
      SELECT TRUE AS from_blocked
      FROM golf_shots p
      WHERE NOT COALESCE(gs.is_penalty, FALSE)
        AND gs.distance_to_hole_before > 0 AND (gs.lie_before IS NOT NULL OR gs.shot_type = 'putting')
        AND p.hole_id = gs.hole_id AND p.shot_number < gs.shot_number
        AND p.lie_after_recovery IS TRUE AND NOT COALESCE(p.is_penalty, FALSE)
        AND NOT EXISTS (
          SELECT 1 FROM golf_shots m
          WHERE m.hole_id = gs.hole_id AND m.shot_number > p.shot_number AND m.shot_number < gs.shot_number
            AND (COALESCE(m.is_penalty, FALSE) OR (
              m.distance_to_hole_before IS NOT NULL AND m.distance_to_hole_before > 0
              AND (m.lie_before IS NOT NULL OR m.shot_type = 'putting'))))
      LIMIT 1
    ) rc ON TRUE
    LEFT JOIN LATERAL (
      SELECT TRUE AS has_origin,
        CASE WHEN o.shot_type='putting' THEN 'green' ELSE sg_normalize_lie(o.lie_before) END AS lie_norm,
        CASE WHEN o.distance_to_hole_before IS NULL THEN NULL
             WHEN o.distance_unit_before='feet' THEN o.distance_to_hole_before/3.0
             ELSE o.distance_to_hole_before END AS dist_yards
      FROM golf_shots o
      WHERE COALESCE(gs.is_penalty, FALSE)
        AND o.hole_id = gs.hole_id AND o.shot_number <> gs.shot_number
        AND NOT COALESCE(o.is_penalty, FALSE) AND COALESCE(o.shot_type, '') <> 'penalty'
      ORDER BY (o.shot_number < gs.shot_number) DESC,
               CASE WHEN o.shot_number < gs.shot_number THEN -o.shot_number ELSE o.shot_number END, o.id
      LIMIT 1
    ) org ON TRUE
    WHERE gs.round_id=p_round_id
      AND (COALESCE(gs.is_penalty, FALSE)
           OR (gs.shot_type IS NOT NULL AND gs.distance_to_hole_before IS NOT NULL AND gs.distance_to_hole_before>0))
  ),
  attributed AS (
    SELECT normalized.*,
      CASE WHEN org_found THEN org_lie_norm ELSE lie_before_norm END AS pen_lie,
      CASE WHEN org_found THEN org_dist_yards ELSE dist_before_yards END AS pen_dist_yards
    FROM normalized
  ),
  categorized AS (
    SELECT CASE
             WHEN is_penalty THEN
               CASE WHEN pen_lie='tee' THEN (CASE WHEN par=3 THEN 'approach' ELSE 'off_tee' END)
                    WHEN pen_lie='green' THEN 'around_green'
                    WHEN pen_dist_yards<=50 THEN 'around_green'
                    ELSE 'approach' END
             WHEN shot_type='putting' THEN 'putting'
             WHEN shot_type='tee' THEN (CASE WHEN par=3 THEN 'approach' ELSE 'off_tee' END)
             WHEN shot_type='around_green' THEN 'around_green'
             ELSE 'approach' END AS category,
      CASE WHEN is_penalty THEN 0 ELSE sg_expected_strokes(lie_before_norm,dist_before_yards,v_scale) END AS exp_before,
      CASE WHEN is_penalty THEN 0 WHEN is_holed THEN 0 WHEN dist_after_yards>0 THEN sg_expected_strokes(lie_after_norm,dist_after_yards,v_scale) ELSE 0 END AS exp_after,
      CASE WHEN is_penalty THEN TRUE ELSE (is_holed OR dist_after_yards>0) END AS has_after
    FROM attributed WHERE dist_before_yards>0 OR is_penalty
  )
  SELECT
    ROUND(COALESCE(SUM(CASE WHEN category='off_tee' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3),
    ROUND(COALESCE(SUM(CASE WHEN category='approach' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3),
    ROUND(COALESCE(SUM(CASE WHEN category='around_green' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3),
    ROUND(COALESCE(SUM(CASE WHEN category='putting' AND has_after THEN exp_before-exp_after-1 END),0)::NUMERIC,3)
  INTO v_off_tee, v_approach, v_around, v_putting FROM categorized;

  sg_tee := v_off_tee; sg_approach := v_approach; sg_around_green := v_around; sg_putting := v_putting;
  sg_total := ROUND((COALESCE(v_off_tee,0)+COALESCE(v_approach,0)+COALESCE(v_around,0)+COALESCE(v_putting,0))::NUMERIC,3);
  RETURN NEXT;
END;
$$;

ALTER FUNCTION "public"."calculate_round_strokes_gained"("p_round_id" "uuid") OWNER TO "postgres";
