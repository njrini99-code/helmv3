-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Practice F5 (RULES.md section E, owner 2026-12-01, kept simple): scored
--   drills.
-- WHY: A coach wants to know how the team did on a drill ("7 of 10 from 6
--   feet") without a stats product. A team drill may carry a score format;
--   the coach enters a score in Run, a player enters their own on their plan,
--   and the drill page lists recent results. Results are practice only: they
--   never feed round stats, strokes gained or anything recruiting-facing.
-- WHAT: (1) golf_team_drills.score_format jsonb, NULL = unscored, else
--   {"type":"makes","attempts":1..100} or {"type":"points"}, each with an
--   optional "best" note (up to 60 characters).
--   (2) golf_practice_drill_results: one result per plan, block, drill and
--   player (entering again replaces it). The format is frozen on the row, so
--   old results still read after the drill's format changes.
--   (3) golf_practice_plan_scored_drills(uuid): the scored team drills in a
--   plan's live version, by block. Players cannot read golf_team_drills (it
--   is coach-only) or, once 20261201090100 is applied, the versions table,
--   so this is how a player's plan learns which blocks take a score.
--   (4) golf_practice_drill_result_record(uuid, text, uuid, uuid, integer):
--   the only write. It resolves the live version and team itself (never the
--   caller's), checks the drill is in that block, checks the value against
--   the format, and records auth.uid() as entered_by.
-- WHO: Read: a team coach reads every result of the team; a player reads
--   only their own (no player ever reads a teammate's result, and there is no
--   leaderboard). Write: a team coach for any active player of the team, on
--   the plan's live version; a player for themselves only, on a live event
--   plan of their team whose practice is not cancelled (or their own
--   make-up), and never over a result a coach entered. Delete: coaches only.
--   No INSERT or UPDATE grant on the table. Cross-team: nothing.
-- ORDER: After 20261026010000..20261026010800 (practice). Independent of
--   20261201090000 and 20261201090100 (neither reads nor writes the other);
--   its functions read versions as their owner, so they keep working after
--   20261201090100 makes versions coach-only. Safe to apply before the app
--   that calls it is deployed.
-- RISK: Low. One nullable column with a NOT VALID check validated at once
--   (every row is NULL), one new table, two functions. No data change.
-- ROLLBACK: supabase/rollbacks/
--   20261201140000_golf_practice_drill_results.rollback.sql
-- VERIFY: SELECT 1 FROM pg_catalog.pg_class WHERE relnamespace =
-- VERIFY: 'public'::regnamespace AND relname = 'golf_practice_drill_results'
-- VERIFY: AND relrowsecurity;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid =
-- VERIFY: 'public.golf_team_drills'::regclass AND attname = 'score_format'
-- VERIFY: AND NOT attisdropped;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid =
-- VERIFY: 'public.golf_team_drills'::regclass AND conname =
-- VERIFY: 'golf_team_drills_score_format_shape' AND convalidated;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname = 'public' AND
-- VERIFY: tablename = 'golf_practice_drill_results' HAVING count(*) = 2;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc WHERE pronamespace =
-- VERIFY: 'public'::regnamespace AND proname IN
-- VERIFY: ('golf_practice_plan_scored_drills',
-- VERIFY: 'golf_practice_drill_result_record') AND prosecdef AND
-- VERIFY: 'search_path=""' = ANY (proconfig) HAVING count(*) = 2;
-- VERIFY: SELECT 1 WHERE NOT has_table_privilege('authenticated',
-- VERIFY: 'public.golf_practice_drill_results', 'INSERT') AND NOT
-- VERIFY: has_table_privilege('authenticated',
-- VERIFY: 'public.golf_practice_drill_results', 'UPDATE') AND NOT
-- VERIFY: has_table_privilege('anon', 'public.golf_practice_drill_results',
-- VERIFY: 'SELECT') AND NOT has_function_privilege('anon',
-- VERIFY: 'public.golf_practice_drill_result_record(uuid, text, uuid, uuid,
-- VERIFY: integer)',
-- VERIFY: 'EXECUTE');

SET lock_timeout = '3s';

-- (1) The drill's score format ----------------------------------------------
ALTER TABLE public.golf_team_drills
ADD COLUMN IF NOT EXISTS score_format jsonb NULL;

COMMENT ON COLUMN public.golf_team_drills.score_format IS
'Practice F5: NULL = unscored; {"type":"makes","attempts":N} (N 1..100) or {"type":"points"}, each with an optional "best" note. Practice only: never round stats or strokes gained.'; -- noqa: LT05

-- Every branch is a CASE, so nothing is cast or measured before its type is
--   known (a CHECK's AND is not evaluated in a promised order).
DO $score_format$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.golf_team_drills'::regclass
      AND conname = 'golf_team_drills_score_format_shape'
  ) THEN
    ALTER TABLE public.golf_team_drills
        ADD CONSTRAINT golf_team_drills_score_format_shape
      CHECK (
        score_format IS NULL
        OR CASE
          WHEN pg_catalog.jsonb_typeof(score_format) <> 'object' THEN false
          WHEN score_format ? 'best' AND (
              pg_catalog.jsonb_typeof(score_format -> 'best') <> 'string'
              OR pg_catalog.char_length(score_format ->> 'best') > 60
          ) THEN false
          WHEN score_format ->> 'type' = 'makes' THEN
            (score_format - 'type' - 'attempts' - 'best') = '{}'::jsonb
            AND CASE
              WHEN pg_catalog.jsonb_typeof(score_format -> 'attempts') = 'number'
                  AND (score_format ->> 'attempts') ~ '^[0-9]{1,3}$'
                THEN (score_format ->> 'attempts')::integer BETWEEN 1 AND 100
              ELSE false
            END
          WHEN score_format ->> 'type' = 'points' THEN
            (score_format - 'type' - 'best') = '{}'::jsonb
          ELSE false
        END
      ) NOT VALID;
  END IF;
END
$score_format$;

ALTER TABLE public.golf_team_drills
VALIDATE CONSTRAINT golf_team_drills_score_format_shape;

-- (2) Results ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.golf_practice_drill_results (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id uuid NOT NULL REFERENCES public.golf_teams (id) ON DELETE CASCADE,
    plan_id uuid NOT NULL REFERENCES public.golf_practice_plans (
        id
    ) ON DELETE CASCADE,
    -- squawk-ignore prefer-bigint-over-int
    version integer NOT NULL,
    block_id text NOT NULL,
    drill_id uuid NOT NULL REFERENCES public.golf_team_drills (
        id
    ) ON DELETE CASCADE,
    player_id uuid NOT NULL REFERENCES public.golf_players (
        id
    ) ON DELETE CASCADE,
    format text NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    value integer NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    attempts integer,
    entered_by uuid NOT NULL,
    entered_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT golf_practice_drill_results_version_fk FOREIGN KEY (
        plan_id, version
    )
    REFERENCES public.golf_practice_plan_versions (
        plan_id, version
    ) ON DELETE CASCADE,
    CONSTRAINT golf_practice_drill_results_one_per_block UNIQUE (
        plan_id, block_id, drill_id, player_id
    ),
    CONSTRAINT golf_practice_drill_results_block_length CHECK (
        char_length(block_id) BETWEEN 1 AND 64
    ),
    CONSTRAINT golf_practice_drill_results_format_check CHECK (
        format IN ('makes', 'points')
    ),
    -- coalesce: a NULL attempts must fail the check, not pass it.
    CONSTRAINT golf_practice_drill_results_value_shape CHECK (
        coalesce(
            CASE
                WHEN format = 'makes'
                    THEN
                        attempts BETWEEN 1 AND 100
                        AND value BETWEEN 0 AND attempts
                ELSE attempts IS null AND value BETWEEN -1000 AND 1000
            END,
            false
        )
    )
);

CREATE INDEX IF NOT EXISTS golf_practice_drill_results_drill_idx
ON public.golf_practice_drill_results (drill_id, entered_at DESC);
CREATE INDEX IF NOT EXISTS golf_practice_drill_results_player_idx
ON public.golf_practice_drill_results (player_id, entered_at DESC);
CREATE INDEX IF NOT EXISTS golf_practice_drill_results_team_idx
ON public.golf_practice_drill_results (team_id);

ALTER TABLE public.golf_practice_drill_results ENABLE ROW LEVEL SECURITY;

-- A coach of the team reads every result; a player reads only their own. It
--   never reads golf_practice_plan_versions (coach-only after 20261201090100).
DROP POLICY IF EXISTS golf_practice_drill_results_select
ON public.golf_practice_drill_results;
CREATE POLICY golf_practice_drill_results_select
ON public.golf_practice_drill_results
FOR SELECT TO authenticated
USING (
    public.is_golf_team_coach(team_id)
    OR (
        public.is_golf_team_player(team_id)
        AND EXISTS (
            SELECT 1 FROM public.golf_players AS gp
            WHERE
                gp.id = golf_practice_drill_results.player_id
                AND gp.user_id = (SELECT auth.uid())
        )
    )
);

-- A coach clears a wrong entry. Players re-enter instead.
DROP POLICY IF EXISTS golf_practice_drill_results_delete
ON public.golf_practice_drill_results;
CREATE POLICY golf_practice_drill_results_delete
ON public.golf_practice_drill_results
FOR DELETE TO authenticated
USING (public.is_golf_team_coach(team_id));

REVOKE ALL ON public.golf_practice_drill_results FROM anon;
REVOKE ALL ON public.golf_practice_drill_results FROM authenticated;
GRANT SELECT, DELETE ON public.golf_practice_drill_results TO authenticated;
GRANT ALL ON public.golf_practice_drill_results TO service_role;

-- (3) The scored drills in a plan's live version ----------------------------
-- A coach of the team, or a player who may read the live version: an event
--   plan of a team they are an active player of whose practice is not
--   cancelled, or their own make-up. Anyone else gets no rows. A version body
--   is flat (blocks at the top); a block's drill is a team block's drill or
--   any of a Stations block's station drills.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_scored_drills(
    p_plan uuid
)
RETURNS TABLE (
    team_id uuid,
    block_id text,
    drill_id uuid,
    name text,
    score_format jsonb,
    scoring jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT DISTINCT ON (b.ord, d.id)
         v.team_id, b.value ->> 'id', d.id, d.name, d.score_format, d.scoring
    FROM public.golf_practice_plan_versions v
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(v.body -> 'blocks') = 'array'
             THEN v.body -> 'blocks' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS b(value, ord)
    CROSS JOIN LATERAL (
      SELECT b.value -> 'drill' AS ref
       WHERE b.value ->> 'kind' = 'team'
      UNION ALL
      SELECT s.value -> 'drill'
        FROM pg_catalog.jsonb_array_elements(
            CASE WHEN b.value ->> 'kind' = 'stations'
                     AND pg_catalog.jsonb_typeof(b.value -> 'stations') = 'array'
                 THEN b.value -> 'stations' ELSE '[]'::jsonb END
        ) AS s(value)
    ) r
    JOIN public.golf_team_drills d
      ON d.team_id = v.team_id
     AND r.ref ->> 'src' = 'team'
     AND d.id::text = r.ref ->> 'id'
   WHERE v.plan_id = p_plan
     AND v.is_live
     AND d.score_format IS NOT NULL
     AND (SELECT auth.uid()) IS NOT NULL
     AND (
       public.is_golf_team_coach(v.team_id)
       OR (
         public.is_golf_team_player(v.team_id)
         AND (
           (v.kind = 'event' AND EXISTS (
              SELECT 1 FROM public.golf_events e
               WHERE e.id = v.event_id
                 AND COALESCE(e.status, '') <> 'cancelled'
                 AND e.cancelled_at IS NULL))
           OR (v.kind = 'makeup' AND EXISTS (
              SELECT 1 FROM public.golf_players gp
               WHERE gp.id = v.for_player_id
                 AND gp.user_id = (SELECT auth.uid())))
         )
       )
     )
   ORDER BY b.ord, d.id;
$$;

-- (4) Record a result ---------------------------------------------------------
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

REVOKE ALL ON FUNCTION public.golf_practice_plan_scored_drills(
    uuid
) FROM public,
anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_scored_drills(
    uuid
) TO authenticated,
service_role;
REVOKE ALL ON FUNCTION public.golf_practice_drill_result_record(
    uuid, text, uuid, uuid, integer
) FROM public,
anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_drill_result_record(
    uuid, text, uuid, uuid, integer
) TO authenticated,
service_role;
