-- ROLLBACK for supabase/migrations/20261203090100_golf_practice_score_coach_guard.sql
--
-- Forward change (held; not applied anywhere when this file was written): the
-- body of golf_practice_drill_result_record(uuid, text, uuid, uuid, integer)
-- is replaced (same signature, grants and checks): its read before the insert
-- (SELECT ... FOR UPDATE) is gone and the "a player never replaces a coach's
-- score" rule is the ON CONFLICT DO UPDATE's own WHERE. No table, policy,
-- grant or row changed.
--
-- Prior state: the function as 20261201140000 created it (applied to
-- production 2026-12-03 through db:apply's body, per HELD.md). The body below
-- is that file's, byte for byte; it was NOT captured from the live catalog
-- (no database access from the agent that wrote this). Before applying the
-- forward migration, capture it read-only:
--   select md5(prosrc) from pg_proc where oid =
--     'public.golf_practice_drill_result_record(uuid, text, uuid, uuid, integer)'::regprocedure;
-- and, if it differs from the body below, use what production returned
-- (pg_get_functiondef).
--
-- WHAT THIS ROLLBACK COSTS: the race comes back. When a coach's and a
-- player's first scores for the same drill arrive together, the player's can
-- replace the coach's. Nothing is lost by rolling back; no result changes.
--
-- Run as postgres, in one transaction (db:apply's path wraps the file in one;
-- add no BEGIN/COMMIT).
--
-- Metadata (fill on apply):
--   forward commit:          (the commit carrying the forward migration on main)
--   forward applied to prod: ____________________ (timestamp, by owner)
--   rollback applied:        ____________________ (timestamp, by owner)
--   approval:                owner; record the apply in supabase/migrations/HELD.md
--   Sentry window:           24 hours after apply: no new issue tagged
--                            feature practice_plans
--
-- VERIFY (after): select prosrc like '%FOR UPDATE%' and prosrc not like '%WHERE v_coach OR r.entered_by = v_uid%' from pg_proc where oid = 'public.golf_practice_drill_result_record(uuid, text, uuid, uuid, integer)'::regprocedure;

SET LOCAL lock_timeout = '3s';

-- 20261201140000's body, verbatim.
CREATE OR REPLACE FUNCTION public.golf_practice_drill_result_record(
    p_plan uuid,
    p_block text,
    p_drill uuid,
    p_player uuid,
    p_value integer
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_team uuid;
  v_format jsonb;
  v_coach boolean;
  v_version integer;
  v_attempts integer;
  v_prev uuid;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'practice_score_forbidden' USING ERRCODE = '42501';
  END IF;
  -- The access rules live in one place: the read players and coaches share.
  SELECT s.team_id, s.score_format INTO v_team, v_format
    FROM public.golf_practice_plan_scored_drills(p_plan) s
   WHERE s.block_id = p_block AND s.drill_id = p_drill
   LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'practice_score_unavailable';
  END IF;
  v_coach := public.is_golf_team_coach(v_team);
  IF NOT v_coach AND NOT EXISTS (
    SELECT 1 FROM public.golf_players gp
     WHERE gp.id = p_player AND gp.user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'practice_score_forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.golf_team_members m
     WHERE m.team_id = v_team AND m.player_id = p_player
       AND m.status = 'active'::public.team_member_status
  ) THEN
    RAISE EXCEPTION 'practice_score_player_not_on_team';
  END IF;
  SELECT v.version INTO v_version
    FROM public.golf_practice_plan_versions v
   WHERE v.plan_id = p_plan AND v.is_live;
  IF v_format ->> 'type' = 'makes' THEN
    v_attempts := (v_format ->> 'attempts')::integer;
    IF p_value IS NULL OR p_value < 0 OR p_value > v_attempts THEN
      RAISE EXCEPTION 'practice_score_value';
    END IF;
  ELSE
    v_attempts := NULL;
    IF p_value IS NULL OR p_value < -1000 OR p_value > 1000 THEN
      RAISE EXCEPTION 'practice_score_value';
    END IF;
  END IF;
  SELECT r.entered_by INTO v_prev
    FROM public.golf_practice_drill_results r
   WHERE r.plan_id = p_plan AND r.block_id = p_block
     AND r.drill_id = p_drill AND r.player_id = p_player
   FOR UPDATE;
  -- A player never replaces a score their coach entered.
  IF FOUND AND NOT v_coach AND v_prev <> v_uid THEN
    RAISE EXCEPTION 'practice_score_coach_entered';
  END IF;
  INSERT INTO public.golf_practice_drill_results AS r
      (team_id, plan_id, version, block_id, drill_id, player_id, format,
       value, attempts, entered_by)
  VALUES
      (v_team, p_plan, v_version, p_block, p_drill, p_player,
       v_format ->> 'type', p_value, v_attempts, v_uid)
  ON CONFLICT (plan_id, block_id, drill_id, player_id) DO UPDATE
     SET version = excluded.version,
         format = excluded.format,
         value = excluded.value,
         attempts = excluded.attempts,
         entered_by = excluded.entered_by,
         entered_at = pg_catalog.now()
  RETURNING r.id INTO v_id;
  RETURN v_id;
END;
$$;

-- 20261201140000's grants (CREATE OR REPLACE keeps them; restated).
REVOKE ALL ON FUNCTION public.golf_practice_drill_result_record(
    uuid, text, uuid, uuid, integer
) FROM public,
anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_drill_result_record(
    uuid, text, uuid, uuid, integer
) TO authenticated,
service_role;
