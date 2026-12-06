-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Qualifiers, Codex review of PR #2717 (2026-12-03): a coach can withdraw or
--   disqualify a player after Reopen squad (Q10, Q12).
-- WHY: golf_set_qualifier_entry_status (20261202090000, applied to production
--   2026-12-03) refuses a WD/DQ while the player has any row in
--   golf_qualifier_selections. Reopen squad keeps the confirmed squad's rows,
--   places on score (top_score) included, and the coach has no control that
--   removes a place on score. So after a reopen every player who made the
--   squad on score is refused ("Take their place on the squad away first.",
--   55000), though the Selection step tells the coach "Reopen the squad to
--   correct a score or withdraw a player."
-- WHAT: CREATE OR REPLACE of golf_set_qualifier_entry_status, same signature,
--   SECURITY DEFINER, search_path '' and grants. One change: a WD/DQ refuses
--   (55000) only while the player is a coach's pick (coach_pick; the coach
--   removes the pick first). A place on score (top_score) left from a confirm
--   the coach reopened, or a tie place, is deleted in the same transaction as
--   the status and the reason; the next confirm writes the places on score
--   from the board. A confirmed squad still refuses every entry change
--   (55000), and putting a player back in the field ('entered') is unchanged.
--   The rest of the body is 20261202090000's, line for line.
-- WHO: unchanged. authenticated and service_role EXECUTE; PUBLIC and anon get
--   nothing. The function still checks that the caller coaches the team.
-- ORDER: after 20261202090000 (applied). Independent of every other held
--   file. Either order with the app: the app needs no change. Until this is
--   applied, a WD/DQ of a player who holds a place on score on a reopened
--   squad is still refused with the 55000 message above, which the app shows
--   the coach as it does today.
-- RISK: LOW. One function body; no table, column, policy, grant or row
--   changes when applied. At run time a WD/DQ also deletes that player's
--   top_score row on a squad that is not confirmed (the player has left the
--   field, so the next confirm would not place them).
-- LOCKS: CREATE OR REPLACE FUNCTION takes no table lock; a call already
--   running finishes on the old body. lock_timeout 3s.
-- ROLLBACK: supabase/rollbacks/
--   20261203090200_golf_qualifier_status_after_reopen.rollback.sql puts the
--   20261202090000 body back verbatim (prosrc md5
--   c1275e8389f8b2ad38fd96e2f8d80e35). A place on score a WD/DQ deleted is
--   not put back; the next confirm writes the places on score from the board.
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc p
-- VERIFY:   WHERE p.pronamespace = 'public'::regnamespace
-- VERIFY:   AND p.proname = 'golf_set_qualifier_entry_status' AND p.prosecdef
-- VERIFY:   AND md5(p.prosrc) = '6df5faccb777d59a126d563c2882e9df';
-- VERIFY: SELECT 1 WHERE NOT has_function_privilege('anon',
-- VERIFY:   'public.golf_set_qualifier_entry_status(uuid, uuid, text, text)',
-- VERIFY:   'EXECUTE');
-- VERIFY: SELECT 1 WHERE has_function_privilege('authenticated',
-- VERIFY:   'public.golf_set_qualifier_entry_status(uuid, uuid, text, text)',
-- VERIFY:   'EXECUTE');

SET LOCAL lock_timeout = '3s';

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
  -- A coach's pick is the coach's to take back first (Remove). A place on
  -- score (top_score) is the board's: one left from a confirm the coach
  -- reopened (the rows stay) or a tie place goes with the WD/DQ, here in the
  -- same transaction; the next confirm writes the places from the board.
  IF EXISTS (
    SELECT 1 FROM public.golf_qualifier_selections s
    WHERE s.qualifier_id = p_qualifier_id AND s.player_id = p_player_id
      AND s.selection_type = 'coach_pick'
  ) THEN
    RAISE EXCEPTION 'Take their place on the squad away first.' USING ERRCODE = '55000';
  END IF;
  DELETE FROM public.golf_qualifier_selections s
    WHERE s.qualifier_id = p_qualifier_id AND s.player_id = p_player_id
      AND s.selection_type = 'top_score';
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
