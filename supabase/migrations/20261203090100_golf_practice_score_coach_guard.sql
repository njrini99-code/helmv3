-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Codex review of PR #2718 (2026-12-03), on 20261201140000. That file was
--   applied to production on 2026-12-03, so the fix is this new file, not an
--   edit of it.
-- WHY: golf_practice_drill_result_record(uuid, text, uuid, uuid, integer)
--   looks for a coach's score with SELECT ... FOR UPDATE and only then runs
--   INSERT ... ON CONFLICT DO UPDATE. When a coach's and a player's first
--   scores for the same drill arrive together, that read finds no row and
--   locks nothing; both inserts go ahead, the one that loses the race takes
--   the conflict update, and a player's score can replace the one their coach
--   entered, which the function means never to happen.
-- WHAT: CREATE OR REPLACE with the same signature, return type, language,
--   SECURITY DEFINER and search_path. The read before the insert is gone; the
--   rule is now the conflict update's own WHERE (v_coach OR r.entered_by =
--   v_uid), which Postgres evaluates against the row it has locked, so it
--   holds however the two writes interleave. A refused update returns no row,
--   and the function then raises practice_score_coach_entered, as before.
--   Every other check, error and result is unchanged.
-- WHO: unchanged. authenticated and service_role may execute; anon may not.
-- APP: no change needed; works before and after this file. The app already
--   reads practice_score_coach_entered as "Your coach already entered this
--   score" (src/lib/golf/practice-scores.ts). Until it is applied the race
--   above stays open; nothing else differs.
-- ORDER: after 20261201140000 (applied). Independent of 20261203090000.
--   Apply any time.
-- RISK: LOW. One function body replaced; no table, policy, grant or row
--   change.
-- LOCKS: none on any table; CREATE OR REPLACE FUNCTION changes the catalog
--   only. lock_timeout 3s.
-- ROLLBACK: supabase/rollbacks/
--   20261203090100_golf_practice_score_coach_guard.rollback.sql restores the
--   body 20261201140000 put on production (and with it the race).
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc WHERE oid =
-- VERIFY: 'public.golf_practice_drill_result_record(uuid, text, uuid, uuid,
-- VERIFY: integer)'::regprocedure AND prosecdef AND 'search_path=""' = ANY
-- VERIFY: (proconfig) AND prosrc LIKE '%WHERE v_coach OR r.entered_by = v_uid%'
-- VERIFY: AND prosrc NOT LIKE '%FOR UPDATE%';
-- VERIFY: SELECT 1 WHERE has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_drill_result_record(uuid, text, uuid, uuid,
-- VERIFY: integer)', 'EXECUTE') AND NOT has_function_privilege('anon',
-- VERIFY: 'public.golf_practice_drill_result_record(uuid, text, uuid, uuid,
-- VERIFY: integer)', 'EXECUTE');

SET LOCAL lock_timeout = '3s';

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
  -- A player never replaces a score their coach entered. The check is the
  --   conflict update's own WHERE, read against the row it locked, so it
  --   holds when a coach's first score lands while the player's is on its
  --   way (a read before the insert finds no row then, and locks nothing).
  --   A refused update returns no row.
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
   WHERE v_coach OR r.entered_by = v_uid
  RETURNING r.id INTO v_id;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'practice_score_coach_entered';
  END IF;
  RETURN v_id;
END;
$$;

-- The grants of 20261201140000. CREATE OR REPLACE keeps them; they are
--   restated so a re-run states them.
REVOKE ALL ON FUNCTION public.golf_practice_drill_result_record(
    uuid, text, uuid, uuid, integer
) FROM public,
anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_drill_result_record(
    uuid, text, uuid, uuid, integer
) TO authenticated,
service_role;
