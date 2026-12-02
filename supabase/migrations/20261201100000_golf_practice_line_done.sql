-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Practice F3 (practice audit RULES.md, 2026-12-01): own-work completion.
-- WHY: A player marks each of their own-work lines done on their plan page;
--   coaches see "6 of 8 done" and who isn't done. Nothing stored that today.
-- WHAT: (1) golf_practice_plan_line_done: one row per (plan, player, block)
--   the player has marked done. Keyed on the plan, not the version, so a
--   republish keeps what was done; `version` records the live version it was
--   marked on. (2) golf_practice_line_done_set(plan, block, done): the only
--   write. A row is written or removed only when the caller is the player the
--   line belongs to, in the plan's LIVE version, while an active player of the
--   team, and the plan's practice is not cancelled. Coaches cannot mark a
--   player's work.
-- WHO: SELECT: a coach of the team reads every row; a player reads only their
--   own. No INSERT, UPDATE or DELETE grant: writes go through (2) only, so
--   RLS denies every direct write.
-- ORDER: After 20261026010000 (practice tables). Independent of
--   20261201090000 / 20261201090100 (player view, PR #2710): this reads the
--   versions table inside SECURITY DEFINER, not through the player's RLS.
-- RISK: Low. New table and function; no change to existing rows or policies.
-- ROLLBACK: supabase/rollbacks/
--   20261201100000_golf_practice_line_done.rollback.sql
-- VERIFY: SELECT 1 FROM pg_catalog.pg_class WHERE relnamespace =
-- VERIFY: 'public'::regnamespace AND relname = 'golf_practice_plan_line_done'
-- VERIFY: AND relrowsecurity;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc WHERE pronamespace =
-- VERIFY: 'public'::regnamespace AND proname = 'golf_practice_line_done_set'
-- VERIFY: AND prosecdef AND 'search_path=""' = ANY (proconfig);
-- VERIFY: SELECT 1 WHERE has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_line_done_set(uuid, text, boolean)', 'EXECUTE')
-- VERIFY: AND NOT has_function_privilege('anon',
-- VERIFY: 'public.golf_practice_line_done_set(uuid, text, boolean)', 'EXECUTE')
-- VERIFY: AND NOT has_table_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_line_done', 'INSERT');

SET lock_timeout = '3s';

CREATE TABLE IF NOT EXISTS public.golf_practice_plan_line_done (
    plan_id uuid NOT NULL REFERENCES public.golf_practice_plans (
        id
    ) ON DELETE CASCADE,
    player_id uuid NOT NULL REFERENCES public.golf_players (
        id
    ) ON DELETE CASCADE,
    team_id uuid NOT NULL REFERENCES public.golf_teams (id) ON DELETE CASCADE,
    block_id text NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    version integer NOT NULL,
    done_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT golf_practice_plan_line_done_pkey PRIMARY KEY (
        plan_id, player_id, block_id
    ),
    CONSTRAINT golf_practice_plan_line_done_block_length CHECK (
        char_length(block_id) BETWEEN 1 AND 64
    ),
    CONSTRAINT golf_practice_plan_line_done_version_positive CHECK (
        version >= 1
    )
);
CREATE INDEX IF NOT EXISTS golf_practice_plan_line_done_team_idx
ON public.golf_practice_plan_line_done (team_id);
CREATE INDEX IF NOT EXISTS golf_practice_plan_line_done_player_idx
ON public.golf_practice_plan_line_done (player_id);

ALTER TABLE public.golf_practice_plan_line_done ENABLE ROW LEVEL SECURITY;

-- Coaches of the team read all; a player reads only their own rows.
DROP POLICY IF EXISTS golf_practice_plan_line_done_select
ON public.golf_practice_plan_line_done;
CREATE POLICY golf_practice_plan_line_done_select
ON public.golf_practice_plan_line_done
FOR SELECT TO authenticated
USING (
    public.is_golf_team_coach(team_id)
    OR (
        public.is_golf_team_player(team_id)
        AND EXISTS (
            SELECT 1 FROM public.golf_players AS gp
            WHERE
                gp.id = golf_practice_plan_line_done.player_id
                AND gp.user_id = (SELECT auth.uid())
        )
    )
);

REVOKE ALL ON public.golf_practice_plan_line_done FROM anon;
REVOKE ALL ON public.golf_practice_plan_line_done FROM authenticated;
GRANT SELECT ON public.golf_practice_plan_line_done TO authenticated;
GRANT ALL ON public.golf_practice_plan_line_done TO service_role;

-- Mark one own-work line done (p_done true) or not done (false). Returns when
--   it was marked done, or NULL when it is not done.
CREATE OR REPLACE FUNCTION public.golf_practice_line_done_set(
    p_plan_id uuid, p_block_id text, p_done boolean
)
RETURNS timestamptz
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_team uuid;
  v_player uuid;
  v_version integer;
  v_at timestamptz;
BEGIN
  IF v_uid IS NULL OR p_plan_id IS NULL OR p_block_id IS NULL
      OR p_done IS NULL THEN
    RAISE EXCEPTION 'practice_plan_forbidden' USING ERRCODE = '42501';
  END IF;
  -- The caller's own line, in the live version, of a practice not called off
  --   (a make-up has no event and is never cancelled).
  SELECT l.team_id, l.player_id, l.version
    INTO v_team, v_player, v_version
    FROM public.golf_practice_plan_lines l
    JOIN public.golf_practice_plan_versions v
      ON v.plan_id = l.plan_id AND v.version = l.version AND v.is_live
    JOIN public.golf_players gp
      ON gp.id = l.player_id AND gp.user_id = v_uid
    LEFT JOIN public.golf_events e ON e.id = v.event_id
   WHERE l.plan_id = p_plan_id
     AND l.block_id = p_block_id
     AND (v.event_id IS NULL OR (e.id IS NOT NULL
         AND e.status IS DISTINCT FROM 'cancelled'
         AND e.cancelled_at IS NULL))
   LIMIT 1;
  IF v_player IS NULL OR NOT public.is_golf_team_player(v_team) THEN
    RAISE EXCEPTION 'practice_plan_forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_done THEN
    -- Marking twice keeps the first time it was done.
    INSERT INTO public.golf_practice_plan_line_done AS d
        (plan_id, player_id, team_id, block_id, version)
    VALUES (p_plan_id, v_player, v_team, p_block_id, v_version)
    ON CONFLICT (plan_id, player_id, block_id)
    DO UPDATE SET version = EXCLUDED.version
    RETURNING d.done_at INTO v_at;
    RETURN v_at;
  END IF;
  DELETE FROM public.golf_practice_plan_line_done d
   WHERE d.plan_id = p_plan_id AND d.player_id = v_player
     AND d.block_id = p_block_id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.golf_practice_line_done_set(
    uuid, text, boolean
) FROM public,
anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_line_done_set(
    uuid, text, boolean
) TO authenticated,
service_role;
