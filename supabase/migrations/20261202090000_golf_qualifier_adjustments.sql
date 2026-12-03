-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Qualifiers audit 2026-12-02: coach corrections (Q1), WD/DQ (Q10),
--   "Left team" (Q11).
-- WHY: (1) A coach had no way to fix a wrong qualifier card: a completed
--   round is locked (guard_golf_round_lifecycle), so the board kept the
--   wrong score.
--   (2) A player who withdrew or was disqualified still ranked, and was counted
--   as "missed a round". (3) An entrant who left the team (or went inactive)
--   vanished from the board with their rounds, because the roster read names
--   active members only.
-- WHAT: (1) golf_qualifier_score_corrections: append-only, one row per
--   correction (round, strokes, to par, what the board had, a required note,
--   who and when). The latest row per player and round overlays that round on
--   the qualifier's board only; golf_rounds is never edited. Coaches insert
--   (not while the squad is confirmed) and read; the player reads their own.
--   golf_qualifier_corrected_scores(uuid[]) gives the team the corrected
--   totals, without notes, so every teammate's board ranks the same.
--   (2) golf_qualifier_entry_reasons: the coach's reason for a WD or DQ,
--   read by the team's coaches and the player it is about. The status itself is
--   golf_qualifier_entries.status ('withdrawn' / 'disqualified'), an existing
--   column. golf_set_qualifier_entry_status(...) writes both at once, checks
--   the caller coaches the team, and refuses while the squad is confirmed or
--   while the player holds a place on it.
--   (3) golf_qualifier_entrant_names(uuid[]): each entrant of a qualifier the
--   caller coaches or plays on, whether they are an active member (on_team),
--   their membership status (inactive and pending stay in the field), and
--   their name for the team's coaches only (a player gets nulls).
--   Former players' names (possibly minors) reach only coaches of the team
--   that ran the qualifier, and only for that qualifier's entrants.
--   The id arrays are capped at 50: a call with more raises 22023 (the app
--   asks 50 at a time), it never silently drops the rest.
-- WHO: authenticated may SELECT both tables (RLS), INSERT corrections (RLS),
--   and EXECUTE the three functions. anon gets nothing.
-- ORDER: After 20261116100000 (qualifier exemptions). Independent of the
--   practice migrations. Safe to apply before or after the app that uses it:
--   until applied, the app reads "missing" (PGRST202 / 42P01) and the board
--   ranks as before; the coach's correction and WD/DQ controls say the feature
--   arrives with the next update.
-- RISK: LOW. Two new tables, three new functions; no change to an existing
--   table, column, policy or row. The new foreign keys take SHARE ROW EXCLUSIVE
--   on golf_qualifiers, golf_players and golf_teams for milliseconds.
-- ROLLBACK: supabase/rollbacks/
--   20261202090000_golf_qualifier_adjustments.rollback.sql
-- VERIFY: SELECT 1 FROM pg_catalog.pg_class
-- VERIFY:   WHERE relnamespace = 'public'::regnamespace
-- VERIFY:   AND relname = 'golf_qualifier_score_corrections'
-- VERIFY:   AND relrowsecurity;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_class
-- VERIFY:   WHERE relnamespace = 'public'::regnamespace
-- VERIFY:   AND relname = 'golf_qualifier_entry_reasons' AND relrowsecurity;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc
-- VERIFY:   WHERE pronamespace = 'public'::regnamespace
-- VERIFY:   AND proname = 'golf_qualifier_corrected_scores' AND prosecdef;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc
-- VERIFY:   WHERE pronamespace = 'public'::regnamespace
-- VERIFY:   AND proname = 'golf_qualifier_entrant_names' AND prosecdef;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc
-- VERIFY:   WHERE pronamespace = 'public'::regnamespace
-- VERIFY:   AND proname = 'golf_set_qualifier_entry_status' AND prosecdef;
-- VERIFY: SELECT 1 WHERE NOT has_function_privilege('anon',
-- VERIFY:   'public.golf_set_qualifier_entry_status(uuid, uuid, text, text)',
-- VERIFY:   'EXECUTE');

SET lock_timeout = '3s';

-- (1) Score corrections ----------------------------------------
CREATE TABLE IF NOT EXISTS public.golf_qualifier_score_corrections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    qualifier_id uuid NOT NULL
    REFERENCES public.golf_qualifiers (id) ON DELETE CASCADE,
    team_id uuid NOT NULL
    REFERENCES public.golf_teams (id) ON DELETE CASCADE,
    player_id uuid NOT NULL
    REFERENCES public.golf_players (id) ON DELETE CASCADE,
    -- The next four are golf scores and round numbers, each held to a
    -- small range (CHECK below); int4 matches golf_rounds.
    -- squawk-ignore prefer-bigint-over-int
    round_number integer NOT NULL CHECK (round_number BETWEEN 1 AND 50),
    -- squawk-ignore prefer-bigint-over-int
    previous_total integer,
    -- squawk-ignore prefer-bigint-over-int
    total_score integer NOT NULL CHECK (total_score BETWEEN 18 AND 200),
    -- squawk-ignore prefer-bigint-over-int
    score_to_par integer NOT NULL CHECK (score_to_par BETWEEN -40 AND 130),
    note text NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 500),
    corrected_by uuid NOT NULL DEFAULT auth.uid(),
    corrected_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.golf_qualifier_score_corrections IS
'Qualifiers audit 2026-12-02 (Q1): a coach''s correction of a player''s '
'qualifier round, append-only. The latest per player and round overlays '
'the round on the qualifier board; golf_rounds is never edited.';

CREATE INDEX IF NOT EXISTS golf_qualifier_score_corrections_slot_idx
ON public.golf_qualifier_score_corrections (
    qualifier_id, player_id, round_number, corrected_at DESC
);
CREATE INDEX IF NOT EXISTS golf_qualifier_score_corrections_team_idx
ON public.golf_qualifier_score_corrections (team_id);
CREATE INDEX IF NOT EXISTS golf_qualifier_score_corrections_player_idx
ON public.golf_qualifier_score_corrections (player_id);

ALTER TABLE public.golf_qualifier_score_corrections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS golf_qualifier_score_corrections_select
ON public.golf_qualifier_score_corrections;
CREATE POLICY golf_qualifier_score_corrections_select
ON public.golf_qualifier_score_corrections
FOR SELECT TO authenticated
USING (
    public.is_golf_team_coach(team_id)
    OR EXISTS (
        SELECT 1 FROM public.golf_players p
        WHERE
            p.id = golf_qualifier_score_corrections.player_id
            AND p.user_id = (SELECT auth.uid())
    )
);

-- A coach of the qualifier's team, in their own name, for an entrant,
-- while the squad is not confirmed.
DROP POLICY IF EXISTS golf_qualifier_score_corrections_insert_coach
ON public.golf_qualifier_score_corrections;
CREATE POLICY golf_qualifier_score_corrections_insert_coach
ON public.golf_qualifier_score_corrections
FOR INSERT TO authenticated
WITH CHECK (
    corrected_by = (SELECT auth.uid())
    AND public.is_golf_team_coach(team_id)
    AND EXISTS (
        SELECT 1 FROM public.golf_qualifiers q
        WHERE
            q.id = golf_qualifier_score_corrections.qualifier_id
            AND q.team_id = golf_qualifier_score_corrections.team_id
            AND q.selection_state IS DISTINCT FROM 'selected'
            AND golf_qualifier_score_corrections.round_number
            <= greatest(q.num_rounds, 1)
    )
    AND EXISTS (
        SELECT 1 FROM public.golf_qualifier_entries e
        WHERE
            e.qualifier_id = golf_qualifier_score_corrections.qualifier_id
            AND e.player_id = golf_qualifier_score_corrections.player_id
    )
);

REVOKE ALL ON public.golf_qualifier_score_corrections FROM anon, authenticated;
GRANT SELECT ON public.golf_qualifier_score_corrections TO authenticated;
-- id and corrected_at are the server's: a writer can't pick which wins.
GRANT INSERT (
    qualifier_id, team_id, player_id, round_number, previous_total,
    total_score, score_to_par, note, corrected_by
) ON public.golf_qualifier_score_corrections TO authenticated;
GRANT ALL ON public.golf_qualifier_score_corrections TO service_role;

-- The corrected totals (no note, no author) for anyone on the team: every
-- board ranks the same.
CREATE OR REPLACE FUNCTION public.golf_qualifier_corrected_scores(
    p_qualifier_ids uuid[]
)
RETURNS TABLE (
    qualifier_id uuid,
    player_id uuid,
    round_number integer,
    total_score integer,
    score_to_par integer,
    corrected_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
BEGIN
  IF p_qualifier_ids IS NULL OR pg_catalog.cardinality(p_qualifier_ids) = 0 THEN
    RETURN;
  END IF;
  IF pg_catalog.cardinality(p_qualifier_ids) > 50 THEN
    RAISE EXCEPTION 'golf_qualifier_corrected_scores: at most 50 qualifier ids per call'
      USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  SELECT DISTINCT ON (c.qualifier_id, c.player_id, c.round_number)
    c.qualifier_id, c.player_id, c.round_number, c.total_score, c.score_to_par, c.corrected_at
  FROM public.golf_qualifier_score_corrections c
  JOIN public.golf_qualifiers q ON q.id = c.qualifier_id AND q.team_id = c.team_id
  WHERE c.qualifier_id = ANY (p_qualifier_ids)
    AND (public.is_golf_team_coach(q.team_id) OR public.is_golf_team_player(q.team_id))
  ORDER BY c.qualifier_id, c.player_id, c.round_number, c.corrected_at DESC, c.id DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.golf_qualifier_corrected_scores(uuid[])
FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_qualifier_corrected_scores(uuid[])
TO authenticated, service_role;

-- (2) WD / DQ --------------------------------------------------
CREATE TABLE IF NOT EXISTS public.golf_qualifier_entry_reasons (
    qualifier_id uuid NOT NULL
    REFERENCES public.golf_qualifiers (id) ON DELETE CASCADE,
    player_id uuid NOT NULL
    REFERENCES public.golf_players (id) ON DELETE CASCADE,
    team_id uuid NOT NULL
    REFERENCES public.golf_teams (id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('withdrawn', 'disqualified')),
    reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 300),
    set_by uuid,
    set_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (qualifier_id, player_id)
);

COMMENT ON COLUMN public.golf_qualifier_score_corrections.previous_total IS
'Audit note only: what the board showed before, as the writer supplied it. '
'Never trusted, never ranked on.';

COMMENT ON TABLE public.golf_qualifier_entry_reasons IS
'Qualifiers audit 2026-12-02 (Q10): why a player withdrew or was '
'disqualified. Written only by golf_set_qualifier_entry_status. A WD or '
'DQ status can exist without a row here (a coach may set the entry status '
'directly); readers treat the reason as optional.';

CREATE INDEX IF NOT EXISTS golf_qualifier_entry_reasons_team_idx
ON public.golf_qualifier_entry_reasons (team_id);
CREATE INDEX IF NOT EXISTS golf_qualifier_entry_reasons_player_idx
ON public.golf_qualifier_entry_reasons (player_id);

ALTER TABLE public.golf_qualifier_entry_reasons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS golf_qualifier_entry_reasons_select
ON public.golf_qualifier_entry_reasons;
CREATE POLICY golf_qualifier_entry_reasons_select
ON public.golf_qualifier_entry_reasons
FOR SELECT TO authenticated
USING (
    public.is_golf_team_coach(team_id)
    OR EXISTS (
        SELECT 1 FROM public.golf_players p
        WHERE
            p.id = golf_qualifier_entry_reasons.player_id
            AND p.user_id = (SELECT auth.uid())
    )
);

REVOKE ALL ON public.golf_qualifier_entry_reasons FROM anon, authenticated;
GRANT SELECT ON public.golf_qualifier_entry_reasons TO authenticated;
GRANT ALL ON public.golf_qualifier_entry_reasons TO service_role;

CREATE OR REPLACE FUNCTION public.golf_set_qualifier_entry_status(
    p_qualifier_id uuid, p_player_id uuid, p_status text, p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_team uuid;
  v_state text;
  v_reason text := pg_catalog.btrim(coalesce(p_reason, ''));
BEGIN
  SELECT q.team_id, q.selection_state INTO v_team, v_state FROM public.golf_qualifiers q WHERE q.id = p_qualifier_id FOR UPDATE;
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'That qualifier wasn''t found.' USING ERRCODE = '22023';
  END IF;
  IF NOT public.is_golf_team_coach(v_team) THEN
    RAISE EXCEPTION 'Only a coach of this team can change an entry.' USING ERRCODE = '42501';
  END IF;
  IF v_state = 'selected' THEN
    RAISE EXCEPTION 'The squad is confirmed. Reopen the squad first.' USING ERRCODE = '55000';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('entered', 'withdrawn', 'disqualified') THEN
    RAISE EXCEPTION 'Unknown entry status.' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.golf_qualifier_entries e WHERE e.qualifier_id = p_qualifier_id AND e.player_id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That player is not entered in this qualifier.' USING ERRCODE = '22023';
  END IF;

  IF p_status = 'entered' THEN
    UPDATE public.golf_qualifier_entries SET status = 'entered'
      WHERE qualifier_id = p_qualifier_id AND player_id = p_player_id AND status IN ('withdrawn', 'disqualified');
    DELETE FROM public.golf_qualifier_entry_reasons WHERE qualifier_id = p_qualifier_id AND player_id = p_player_id;
    RETURN;
  END IF;

  IF pg_catalog.char_length(v_reason) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'Give a reason (up to 300 characters).' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.golf_qualifier_selections s WHERE s.qualifier_id = p_qualifier_id AND s.player_id = p_player_id) THEN
    RAISE EXCEPTION 'Take their place on the squad away first.' USING ERRCODE = '55000';
  END IF;
  UPDATE public.golf_qualifier_entries SET status = p_status WHERE qualifier_id = p_qualifier_id AND player_id = p_player_id;
  INSERT INTO public.golf_qualifier_entry_reasons (qualifier_id, player_id, team_id, status, reason, set_by, set_at)
    VALUES (p_qualifier_id, p_player_id, v_team, p_status, v_reason, auth.uid(), pg_catalog.now())
    ON CONFLICT (qualifier_id, player_id) DO UPDATE
      SET status = excluded.status, reason = excluded.reason, set_by = excluded.set_by, set_at = excluded.set_at;
END;
$$;

REVOKE ALL ON FUNCTION public.golf_set_qualifier_entry_status(
    uuid, uuid, text, text
) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_set_qualifier_entry_status(
    uuid, uuid, text, text
) TO authenticated, service_role;

-- (3) Entrants the roster no longer names --------------------
CREATE OR REPLACE FUNCTION public.golf_qualifier_entrant_names(
    p_qualifier_ids uuid[]
)
RETURNS TABLE (
    qualifier_id uuid,
    player_id uuid,
    first_name text,
    last_name text,
    on_team boolean,
    member_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
BEGIN
  IF p_qualifier_ids IS NULL OR pg_catalog.cardinality(p_qualifier_ids) = 0 THEN
    RETURN;
  END IF;
  IF pg_catalog.cardinality(p_qualifier_ids) > 50 THEN
    RAISE EXCEPTION 'golf_qualifier_entrant_names: at most 50 qualifier ids per call'
      USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  SELECT
    e.qualifier_id,
    e.player_id,
    CASE WHEN public.is_golf_team_coach(q.team_id) THEN p.first_name END,
    CASE WHEN public.is_golf_team_coach(q.team_id) THEN p.last_name END,
    EXISTS (
      SELECT 1 FROM public.golf_team_members m
      WHERE m.team_id = q.team_id AND m.player_id = e.player_id
        AND m.status = 'active'::public.team_member_status
    ),
    (
      SELECT m.status::text FROM public.golf_team_members m
      WHERE m.team_id = q.team_id AND m.player_id = e.player_id
      ORDER BY (m.status = 'active'::public.team_member_status) DESC,
        (m.status = 'removed'::public.team_member_status) ASC
      LIMIT 1
    )
  FROM public.golf_qualifier_entries e
  JOIN public.golf_qualifiers q ON q.id = e.qualifier_id
  JOIN public.golf_players p ON p.id = e.player_id
  WHERE e.qualifier_id = ANY (p_qualifier_ids)
    AND (public.is_golf_team_coach(q.team_id) OR public.is_golf_team_player(q.team_id));
END;
$$;

REVOKE ALL ON FUNCTION public.golf_qualifier_entrant_names(uuid[])
FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_qualifier_entrant_names(uuid[])
TO authenticated, service_role;

RESET lock_timeout;
