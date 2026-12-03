-- DECLARATIVE: exempt data recompute only, no object created or altered
-- Recompute stored strokes gained after 20261202120000 (a par-3 tee shot is
-- Approach, stats audit 2026-12-02, S4).
-- STATUS: WRITTEN — HOLD — NOT APPLIED. Owner decides: it changes historical
-- strokes gained numbers (supabase/migrations/HELD.md). Apply only after
-- 20261202120000; the guard below refuses otherwise.
--
-- WHAT IT DOES. Recalculates every completed, non-test round that has a
-- shot-tracked tee shot on a par 3 (the only rounds 20261202120000 moves), with
-- the fixed function, so golf_rounds and golf_round_stats_cache carry the new
-- split. A round's total does not move; Off the tee goes down by its par-3 tee
-- shots' strokes gained and Approach goes up by the same amount. Rounds whose
-- strokes gained was estimated from the scorecard (no usable shot) are not
-- touched: the estimate has no tee shot.
--
-- DRY RUN FIRST (read-only; the counts this file prints before it writes):
--   SELECT count(DISTINCT gs.round_id) AS rounds,
--          count(DISTINCT gr.player_id) AS players
--     FROM public.golf_shots gs
--     JOIN public.golf_holes gh ON gh.id = gs.hole_id
--     JOIN public.golf_rounds gr ON gr.id = gs.round_id
--    WHERE gs.shot_type = 'tee' AND gh.par = 3
--      AND gs.distance_to_hole_before > 0
--      AND gr.status = 'completed' AND gr.is_test IS NOT TRUE;
-- Or run the whole file inside BEGIN; ... ROLLBACK; and read the NOTICE.
--
-- SIZE. Each recalculation updates one golf_rounds row, which fires the
-- per-row player-cache trigger (20260930150000's header: about 700 rounds in
-- one API statement can time out). If the dry-run count is large, run the
-- recalculation in batches of players instead of this file, as
-- 20260930150000's RECOMPUTE block does, then the follow-ups below.
--
-- AFTER (separate statements, service role, as 20260930150000's RECOMPUTE):
--   SELECT public.refresh_player_stats_cache(p.id) FROM public.golf_players p
--    WHERE EXISTS (SELECT 1 FROM public.golf_rounds r
--                  WHERE r.player_id = p.id AND r.status = 'completed');
--   SELECT * FROM public.refresh_player_standing(
--     ARRAY(SELECT id FROM public.golf_teams));
--   SELECT * FROM public.refresh_player_standing_round_metrics(
--     ARRAY(SELECT id FROM public.golf_teams));
--   SELECT * FROM public.refresh_player_standing_shot_metrics(
--     ARRAY(SELECT id FROM public.golf_teams));
-- The Clubhouse Stats pages read the stored per-round columns, so they follow
-- as soon as this file has run.
--
-- ROLLBACK: apply the rollback file of 20261202120000 (supabase/rollbacks/) to
-- put the old function bodies back, then apply
-- supabase/rollbacks/20261202120100_golf_sg_par3_recompute.rollback.sql. It
-- recalculates the same rounds with the old body and refuses unless the old
-- body is live. This file cannot be run again for that: its guard above
-- requires the new body.
--
-- noqa: disable=LT05
-- VERIFY: select 1 where not exists (select 1 from public.golf_shots gs join public.golf_holes gh on gh.id = gs.hole_id join public.golf_rounds gr on gr.id = gs.round_id where gs.shot_type = 'tee' and gh.par = 3 and gs.distance_to_hole_before > 0 and gr.status = 'completed' and gr.is_test is not true and gr.strokes_gained_total is null);
-- noqa: enable=LT05

DO $recompute$
DECLARE
  v_src text;
  v_rounds integer;
  v_players integer;
  v_round uuid;
BEGIN
  SELECT p.prosrc INTO v_src
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'recalculate_round_strokes_gained';
  IF v_src IS NULL OR md5(v_src) <> '1b99083c3703be4733a86a5eb380fffa' THEN
    RAISE EXCEPTION
      'sg par-3 recompute: apply 20261202120000 first (live body md5 %).',
      md5(v_src);
  END IF;

  SELECT count(DISTINCT gs.round_id), count(DISTINCT gr.player_id)
  INTO v_rounds, v_players
  FROM public.golf_shots gs
  JOIN public.golf_holes gh ON gh.id = gs.hole_id
  JOIN public.golf_rounds gr ON gr.id = gs.round_id
  WHERE gs.shot_type = 'tee' AND gh.par = 3
    AND gs.distance_to_hole_before > 0
    AND gr.status = 'completed' AND gr.is_test IS NOT TRUE;
  RAISE NOTICE 'sg par-3 recompute: % rounds of % players to recalculate',
    v_rounds, v_players;

  FOR v_round IN
    SELECT DISTINCT gs.round_id
    FROM public.golf_shots gs
    JOIN public.golf_holes gh ON gh.id = gs.hole_id
    JOIN public.golf_rounds gr ON gr.id = gs.round_id
    WHERE gs.shot_type = 'tee' AND gh.par = 3
      AND gs.distance_to_hole_before > 0
      AND gr.status = 'completed' AND gr.is_test IS NOT TRUE
    ORDER BY gs.round_id
  LOOP
    PERFORM public.recalculate_round_strokes_gained(v_round);
  END LOOP;
END
$recompute$;
