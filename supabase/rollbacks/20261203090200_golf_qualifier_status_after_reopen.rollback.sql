-- ROLLBACK for supabase/migrations/20261203090200_golf_qualifier_status_after_reopen.sql
--
-- Forward change (held; not applied anywhere when this file was written,
-- 2026-12-03, branch agent/codex-qualifiers, PR #2717): one function body,
-- public.golf_set_qualifier_entry_status(uuid, uuid, text, text). A WD/DQ
-- refuses only a coach's pick and deletes a place on score (top_score) on a
-- squad that is not confirmed. No table, column, policy, grant or row changed
-- when it was applied.
--
-- Prior definition: the body 20261202090000_golf_qualifier_adjustments.sql
-- created, verbatim (applied to production 2026-12-03 from that file; prosrc
-- md5 c1275e8389f8b2ad38fd96e2f8d80e35, the same body
-- supabase/schemas/functions/public.sql carried before 20261203090200). Taken
-- from the repo file, not captured from the live catalog: before running this,
-- read the live body read-only and expect the forward body's md5,
-- 6df5faccb777d59a126d563c2882e9df:
--   SELECT md5(p.prosrc) FROM pg_catalog.pg_proc p
--   WHERE p.pronamespace = 'public'::regnamespace
--     AND p.proname = 'golf_set_qualifier_entry_status';
-- Anything else means the function changed again since; stop and look.
--
-- WHAT THIS ROLLBACK COSTS: a WD/DQ is refused again while the player has any
-- selection row, so after Reopen squad a coach cannot withdraw or disqualify
-- a player who made the squad on score (the bug the forward change fixed). A
-- place on score a WD/DQ already deleted is not put back; the next confirm
-- writes the places on score from the board, and the player, out of the
-- field, takes none. Entry statuses and reasons are untouched. The app needs
-- no change either way.
--
-- Verify after: the first query above returns
-- c1275e8389f8b2ad38fd96e2f8d80e35, and anon still has no EXECUTE:
--   SELECT has_function_privilege('anon',
--     'public.golf_set_qualifier_entry_status(uuid, uuid, text, text)',
--     'EXECUTE');  -- false
-- Record the rollback on the 20261203090200 row of supabase/migrations/HELD.md.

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
