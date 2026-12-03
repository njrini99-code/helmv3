-- Rollback for 20261202120100_golf_sg_par3_recompute.sql: recalculate the
-- rounds it recalculated, with the OLD function bodies, so stored Off the tee
-- and Approach go back to the old split (a round's total does not move).
-- Order: apply supabase/rollbacks/20261202120000_golf_sg_par3_tee_is_approach.rollback.sql
-- first (it puts the old bodies back); this file refuses unless the old
-- recalculate_round_strokes_gained is live (prosrc md5 d15c80bf...).
-- Same size and follow-up notes as the forward file (batches of players if the
-- count is large; then refresh_player_stats_cache and the standing refreshes).
-- Run it with the service role: db:apply wraps it in one transaction.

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
  IF v_src IS NULL OR md5(v_src) <> 'd15c80bf32435a26cbe6de38a2dee8d8' THEN
    RAISE EXCEPTION
      'sg par-3 recompute rollback: apply the rollback of 20261202120000 first (live body md5 %).',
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
  RAISE NOTICE 'sg par-3 recompute rollback: % rounds of % players to recalculate',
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
