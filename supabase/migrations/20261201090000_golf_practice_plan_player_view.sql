-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Practice audit 2026-12-01, finding 2 (P0), part 1 of 2: additive.
-- WHY: A player reads a plan's live version straight from
--   golf_practice_plan_versions, and its body names every group's players, the
--   whole rotation grid and every course pairing. Only the UI hid them
--   (toSheetModel), so the browser key read every teammate's group. Players may
--   be minors. This adds the read players move to: the live version projected
--   for the caller. Part 2 (20261201090100) then takes the player branch out of
--   the table's SELECT policy.
-- WHAT: (1) golf_practice_plan_player_body(jsonb, uuid): a pure projection of a
--   version body for one player. Every block stays (a player's clock adds up
--   every block's length), so nothing later in the day moves. Groups keep their
--   order (a group's letter is its position) but every group other than the
--   caller's is a stub with no name and no players. A Stations block gets an
--   explicit grid (the automatic rotation is worked out here, as autoGrid does
--   in model.ts), keeps only the stations the caller's group is at, and only
--   their cells. A Course block keeps the pairings that include the caller; the
--   others stay as entries with no players, so "has pairings, caller in none"
--   still reads as "not playing". Top-level players is the caller alone. why,
--   coach_why and every lines key are dropped.
--   (2) golf_practice_plan_player_live(uuid) and
--   golf_practice_plan_player_view(uuid): the caller's readable live versions
--   (a team's, or one plan's), body projected. Readable means what the
--   versions policy allowed players: the live version of an event plan on a
--   team they are an active player of, or of their own make-up. Anyone else
--   gets no rows. Rule R20 (practice audit RULES.md): a plan taken down (no
--   live version) or whose practice is cancelled (status 'cancelled' or
--   cancelled_at set) returns nothing, as the app already reads it as gone.
--   (3) golf_practice_plan_version_is_live(uuid, integer), used by the own-work
--   lines policy in place of its subquery on golf_practice_plan_versions: that
--   subquery ran under the player's RLS and would see nothing once part 2
--   applies, so players would lose their own lines.
-- WHO: authenticated may execute (2) and (3). (1) is not granted: only the
--   SECURITY DEFINER functions here call it.
-- ORDER: After 20261026010000..20261104090000 (practice). Before
--   20261201090100. Safe to apply before the app that calls it is deployed.
-- RISK: New functions; the lines policy is replaced by an equivalent one. No
--   table, column or data change. No lock beyond the policy swap.
-- ROLLBACK: supabase/rollbacks/
--   20261201090000_golf_practice_plan_player_view.rollback.sql
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc WHERE pronamespace =
-- VERIFY: 'public'::regnamespace AND proname IN
-- VERIFY: ('golf_practice_plan_player_body', 'golf_practice_plan_player_live',
-- VERIFY: 'golf_practice_plan_player_view',
-- VERIFY: 'golf_practice_plan_version_is_live')
-- VERIFY: HAVING count(*) = 4;
-- VERIFY: SELECT 1 WHERE has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_player_view(uuid)', 'EXECUTE') AND
-- VERIFY: has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_player_live(uuid)', 'EXECUTE') AND NOT
-- VERIFY: has_function_privilege('anon',
-- VERIFY: 'public.golf_practice_plan_player_view(uuid)', 'EXECUTE') AND NOT
-- VERIFY: has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_player_body(jsonb, uuid)', 'EXECUTE');
-- VERIFY: SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname = 'public' AND
-- VERIFY: policyname = 'golf_practice_plan_lines_select' AND qual LIKE
-- VERIFY: '%golf_practice_plan_version_is_live%';

SET lock_timeout = '3s';

CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_body(
    p_body jsonb,
    p_player uuid
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_me text := p_player::text;
  v_gid text;
  v_groups jsonb;
  v_blocks jsonb := '[]'::jsonb;
  b jsonb;
  v_stations jsonb;
  v_ids jsonb;
  v_grid jsonb;
  v_row jsonb;
  v_cols int[];
  v_n int;
  v_turns int;
  v_t int;
  v_i int;
  v_cell text;
  v_keep jsonb;
BEGIN
  IF p_body IS NULL OR pg_catalog.jsonb_typeof(p_body) <> 'object' THEN
    RETURN NULL;
  END IF;

  -- The caller's group: the first that lists them (as model.ts finds it).
  SELECT g.value ->> 'id' INTO v_gid
    FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(p_body -> 'groups') = 'array'
             THEN p_body -> 'groups' ELSE '[]'::jsonb END)
        WITH ORDINALITY AS g(value, ord)
   WHERE pg_catalog.jsonb_typeof(g.value -> 'players') = 'array'
     AND (g.value -> 'players') ? v_me
   ORDER BY g.ord
   LIMIT 1;

  -- Groups in their order; any group but the caller's is an empty stub.
  SELECT COALESCE(pg_catalog.jsonb_agg(
      CASE WHEN v_gid IS NOT NULL AND g.value ->> 'id' = v_gid THEN g.value
           ELSE pg_catalog.jsonb_build_object('id', '_' || g.ord, 'name', '',
               'players', '[]'::jsonb, 'savedGroupId', NULL)
      END ORDER BY g.ord), '[]'::jsonb)
    INTO v_groups
    FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(p_body -> 'groups') = 'array'
             THEN p_body -> 'groups' ELSE '[]'::jsonb END)
        WITH ORDINALITY AS g(value, ord);

  FOR b IN
    SELECT x.value
      FROM pg_catalog.jsonb_array_elements(
          CASE WHEN pg_catalog.jsonb_typeof(p_body -> 'blocks') = 'array'
               THEN p_body -> 'blocks' ELSE '[]'::jsonb END)
          WITH ORDINALITY AS x(value, ord)
     ORDER BY x.ord
  LOOP
    IF pg_catalog.jsonb_typeof(b) <> 'object' THEN
      CONTINUE;
    END IF;
    b := b - 'why' - 'coach_why';

    IF b ->> 'kind' = 'own' THEN
      b := pg_catalog.jsonb_set(b, '{lines}', '{}'::jsonb);

    ELSIF b ->> 'kind' = 'stations' THEN
      v_stations := CASE WHEN pg_catalog.jsonb_typeof(b -> 'stations') = 'array'
          THEN b -> 'stations' ELSE '[]'::jsonb END;
      v_ids := CASE WHEN pg_catalog.jsonb_typeof(b -> 'groupIds') = 'array'
          THEN b -> 'groupIds' ELSE '[]'::jsonb END;
      v_n := pg_catalog.jsonb_array_length(v_stations);

      IF pg_catalog.jsonb_typeof(b -> 'grid') = 'array' THEN
        v_grid := b -> 'grid';
      ELSE
        -- autoGrid (model.ts): [turn][station]; group i starts at station i and
        --   moves one station a turn; a later group overwrites an earlier one.
        v_turns := CASE WHEN pg_catalog.jsonb_typeof(b -> 'turns') = 'number'
            THEN GREATEST(0, (b ->> 'turns')::numeric::int) ELSE 0 END;
        v_grid := '[]'::jsonb;
        FOR v_t IN 0 .. v_turns - 1 LOOP
          SELECT COALESCE(pg_catalog.jsonb_agg(
              COALESCE((
                SELECT gi.value #>> '{}'
                  FROM pg_catalog.jsonb_array_elements(v_ids)
                      WITH ORDINALITY AS gi(value, ord)
                 WHERE v_n > 0 AND ((gi.ord - 1 + v_t) % v_n) = s.i
                 ORDER BY gi.ord DESC
                 LIMIT 1), '') ORDER BY s.i), '[]'::jsonb)
            INTO v_row
            FROM pg_catalog.generate_series(0, v_n - 1) AS s(i);
          v_grid := v_grid || pg_catalog.jsonb_build_array(v_row);
        END LOOP;
      END IF;

      -- The station columns the caller's group is at in any turn.
      SELECT COALESCE(pg_catalog.array_agg(DISTINCT c.ord::int - 1), '{}')
        INTO v_cols
        FROM pg_catalog.jsonb_array_elements(v_grid) AS r(value)
        CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
            CASE WHEN pg_catalog.jsonb_typeof(r.value) = 'array'
                 THEN r.value ELSE '[]'::jsonb END)
            WITH ORDINALITY AS c(value, ord)
       WHERE v_gid IS NOT NULL AND c.value #>> '{}' = v_gid
         AND c.ord <= v_n;

      -- Those columns only, in order, with every other group's cell blanked.
      SELECT COALESCE(pg_catalog.jsonb_agg((
          SELECT COALESCE(pg_catalog.jsonb_agg(
              CASE WHEN c.value #>> '{}' = v_gid THEN c.value
                   ELSE '""'::jsonb END
              ORDER BY c.ord), '[]'::jsonb)
            FROM pg_catalog.jsonb_array_elements(
                CASE WHEN pg_catalog.jsonb_typeof(r.value) = 'array'
                     THEN r.value ELSE '[]'::jsonb END)
                WITH ORDINALITY AS c(value, ord)
           WHERE (c.ord::int - 1) = ANY (v_cols)
        ) ORDER BY r.ord), '[]'::jsonb)
        INTO v_grid
        FROM pg_catalog.jsonb_array_elements(v_grid)
            WITH ORDINALITY AS r(value, ord);

      SELECT COALESCE(pg_catalog.jsonb_agg(s.value ORDER BY s.ord), '[]'::jsonb)
        INTO v_keep
        FROM pg_catalog.jsonb_array_elements(v_stations)
            WITH ORDINALITY AS s(value, ord)
       WHERE (s.ord::int - 1) = ANY (v_cols);

      b := b || pg_catalog.jsonb_build_object(
          'stations', v_keep,
          'grid', v_grid,
          'groupIds', CASE WHEN v_gid IS NOT NULL AND v_ids ? v_gid
              THEN pg_catalog.jsonb_build_array(v_gid) ELSE '[]'::jsonb END);

    ELSIF b ->> 'kind' = 'course'
        AND pg_catalog.jsonb_typeof(b -> 'pairings') = 'array' THEN
      SELECT COALESCE(pg_catalog.jsonb_agg(
          CASE WHEN pg_catalog.jsonb_typeof(p.value -> 'players') = 'array'
                    AND (p.value -> 'players') ? v_me
               THEN p.value
               ELSE pg_catalog.jsonb_build_object('teeMin', p.value -> 'teeMin',
                   'players', '[]'::jsonb)
          END ORDER BY p.ord), '[]'::jsonb)
        INTO v_keep
        FROM pg_catalog.jsonb_array_elements(b -> 'pairings')
            WITH ORDINALITY AS p(value, ord);
      b := pg_catalog.jsonb_set(b, '{pairings}', v_keep);
    END IF;

    v_blocks := v_blocks || pg_catalog.jsonb_build_array(b);
  END LOOP;

  RETURN (p_body - 'why' - 'coach_why' - 'variants' - 'lines')
    || pg_catalog.jsonb_build_object(
      'players', CASE
          WHEN pg_catalog.jsonb_typeof(p_body -> 'players') = 'array'
              AND (p_body -> 'players') ? v_me
          THEN pg_catalog.jsonb_build_array(v_me)
          ELSE '[]'::jsonb
      END,
      'groups', v_groups,
      'blocks', v_blocks);
END;
$$;

-- The caller's readable live versions, body projected for them. p_team and
--   p_plan narrow it; NULL means any. Not granted: the two wrappers below are
--   the API.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_rows(
    p_team uuid,
    p_plan uuid
)
RETURNS TABLE (
    plan_id uuid,
    version integer,
    title text,
    kind text,
    event_id uuid,
    team_id uuid,
    body jsonb,
    published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT v.plan_id, v.version, v.title, v.kind, v.event_id, v.team_id,
         public.golf_practice_plan_player_body(v.body, me.player_id),
         v.published_at
    FROM public.golf_practice_plan_versions v
    CROSS JOIN LATERAL (
      SELECT gp.id AS player_id
        FROM public.golf_team_members m
        JOIN public.golf_players gp ON gp.id = m.player_id
       WHERE m.team_id = v.team_id
         AND m.status = 'active'::public.team_member_status
         AND gp.user_id = (SELECT auth.uid())
       ORDER BY (gp.id = v.for_player_id) DESC NULLS LAST, gp.id
       LIMIT 1
    ) me
   WHERE v.is_live
     AND (p_team IS NULL OR v.team_id = p_team)
     -- Unscoped (NULL team): only the caller's own active teams are scanned;
     --   the membership join below decides who reads either way.
     AND (p_team IS NOT NULL OR p_plan IS NOT NULL
          OR v.team_id IN (SELECT public.get_current_player_team_ids()))
     AND (p_plan IS NULL OR v.plan_id = p_plan)
     AND (
       -- R20: an event plan whose practice was called off is no plan to a
       --   player (the coach's live version stays until taken down).
       (v.kind = 'event' AND EXISTS (
         SELECT 1 FROM public.golf_events e
          WHERE e.id = v.event_id
            AND e.status IS DISTINCT FROM 'cancelled'
            AND e.cancelled_at IS NULL
       ))
       OR (v.kind = 'makeup' AND EXISTS (
         SELECT 1 FROM public.golf_players gp
          WHERE gp.id = v.for_player_id AND gp.user_id = (SELECT auth.uid())
       ))
     )
   ORDER BY v.published_at DESC, v.plan_id
   LIMIT 200;
$$;

-- A player's live plans on a team (NULL: every team they play on), newest
--   first, at most 200.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_live(
    p_team_id uuid DEFAULT NULL
)
RETURNS TABLE (
    plan_id uuid,
    version integer,
    title text,
    kind text,
    event_id uuid,
    team_id uuid,
    body jsonb,
    published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT * FROM public.golf_practice_plan_player_rows(p_team_id, NULL);
$$;

-- One plan's live version as the caller may read it: no row when there is no
--   live version, or the caller may not read it.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_player_view(
    p_plan_id uuid
)
RETURNS TABLE (
    plan_id uuid,
    version integer,
    title text,
    kind text,
    event_id uuid,
    team_id uuid,
    body jsonb,
    published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT * FROM public.golf_practice_plan_player_rows(NULL, p_plan_id)
   WHERE p_plan_id IS NOT NULL;
$$;

-- Whether a plan's version is the live one. Says nothing else; the lines
--   policy uses it so its check does not depend on who can read versions.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_version_is_live(
    p_plan_id uuid,
    p_version integer
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.golf_practice_plan_versions v
     WHERE v.plan_id = p_plan_id AND v.version = p_version AND v.is_live
  );
$$;

-- Own-work lines: as before (coaches read all; a player reads only their own,
--   only in a live version), with the live check through the helper.
DROP POLICY IF EXISTS golf_practice_plan_lines_select
ON public.golf_practice_plan_lines;
CREATE POLICY golf_practice_plan_lines_select ON public.golf_practice_plan_lines
FOR SELECT TO authenticated
USING (
    public.is_golf_team_coach(team_id)
    OR (
        public.is_golf_team_player(team_id)
        AND EXISTS (
            SELECT 1 FROM public.golf_players AS gp
            WHERE
                gp.id = golf_practice_plan_lines.player_id
                AND gp.user_id = (SELECT auth.uid())
        )
        AND public.golf_practice_plan_version_is_live(
            golf_practice_plan_lines.plan_id, golf_practice_plan_lines.version
        )
    )
);

REVOKE ALL ON FUNCTION public.golf_practice_plan_player_body(jsonb, uuid)
FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_rows(uuid, uuid)
FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_live(uuid)
FROM public, anon;
REVOKE ALL ON FUNCTION public.golf_practice_plan_player_view(uuid)
FROM public, anon;
REVOKE ALL ON FUNCTION public.golf_practice_plan_version_is_live(
    uuid, integer
)
FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_live(uuid)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_view(uuid)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_version_is_live(
    uuid, integer
)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_body(jsonb, uuid)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_rows(uuid, uuid)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_live(uuid)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_player_view(uuid)
TO service_role;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_version_is_live(
    uuid, integer
)
TO service_role;
