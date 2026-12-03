-- ROLLBACK for 20261202130000_golf_tournament_results_integrity.sql.
-- Restores the six functions verbatim as they were before it (captured with
-- pg_get_functiondef from a stack carrying every earlier migration), then
-- drops what it added. Run with npm run db:apply -- <this file> (no
-- BEGIN/COMMIT here).
--
-- DATA: score notes moved to golf_tournament_score_notes are copied back to
-- golf_tournament_player_rounds.note before the table is dropped. Rounds in the
-- 'cancelled' state go back to 'final' (their partial scores then count again,
-- as before this file), and 'cancelled' result marks become 'final' marks.
-- substitutions stays true where the backfill set it (harmless: the old app
-- never reads it), the backfilled is_us field rows stay, and the
-- lineup_published_entries column is dropped.

set local lock_timeout = '3s';

drop trigger if exists golf_shots_tournament_freeze on public.golf_shots;
drop trigger if exists golf_holes_tournament_freeze on public.golf_holes;
drop function if exists helm_private.guard_tournament_linked_holes();
drop trigger if exists golf_tpr_a_freeze on public.golf_tournament_player_rounds;
drop trigger if exists golf_tpr_b_note_private on public.golf_tournament_player_rounds;
drop trigger if exists golf_tournaments_us_row on public.golf_tournaments;
drop function if exists helm_private.guard_tournament_score_write();
drop function if exists helm_private.tournament_score_note_private();
drop function if exists helm_private.ensure_tournament_us_row();

update public.golf_tournament_player_rounds pr
set note = n.note
from public.golf_tournament_score_notes n
where n.round_event_id = pr.round_event_id and n.player_id = pr.player_id;
drop table if exists public.golf_tournament_score_notes;

update public.golf_tournament_rounds set status = 'final' where status = 'cancelled';
alter table public.golf_tournament_rounds drop constraint if exists golf_tournament_rounds_status_check;
alter table public.golf_tournament_rounds add constraint golf_tournament_rounds_status_check
  check (status in ('upcoming', 'live', 'suspended_weather', 'suspended_other', 'final'));
-- result marks are append-only for authenticated; this runs as the owner.
update public.golf_tournament_result_marks set state = 'final' where state = 'cancelled';
alter table public.golf_tournament_result_marks drop constraint if exists golf_tournament_result_marks_state_check;
alter table public.golf_tournament_result_marks add constraint golf_tournament_result_marks_state_check
  check (state in ('final', 'official', 'reopened'));

alter table public.golf_tournaments alter column substitutions set default false;

CREATE OR REPLACE FUNCTION public.golf_tournament_set_round_status(p_round_event_id uuid, p_status text, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path = ''
AS $function$
DECLARE
  v_round public.golf_tournament_rounds%ROWTYPE;
  v_t public.golf_tournaments%ROWTYPE;
  v_from text;
  v_ok boolean;
BEGIN
  SELECT * INTO v_round FROM public.golf_tournament_rounds r WHERE r.round_event_id = p_round_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_t FROM public.golf_tournaments t WHERE t.id = v_round.tournament_id;
  IF NOT public.is_golf_team_coach(v_t.team_id) THEN
    RAISE EXCEPTION 'not_coach' USING ERRCODE = 'P0001';
  END IF;
  v_from := v_round.status;
  v_ok := CASE
    WHEN v_from = 'upcoming' THEN p_status IN ('live', 'final')
    WHEN v_from = 'live' THEN p_status IN ('suspended_weather', 'suspended_other', 'final')
    WHEN v_from IN ('suspended_weather', 'suspended_other') THEN p_status IN ('live', 'final')
    WHEN v_from = 'final' THEN p_status = 'live'
    ELSE false
  END;
  IF NOT coalesce(v_ok, false) THEN
    RAISE EXCEPTION 'bad_transition' USING ERRCODE = 'P0001',
      DETAIL = format('%s -> %s', v_from, p_status);
  END IF;
  IF v_from = 'final' AND btrim(coalesce(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;
  IF v_from = 'upcoming' AND EXISTS (
    SELECT 1 FROM public.golf_tournament_rounds r
    WHERE r.tournament_id = v_round.tournament_id
      AND r.round_number < v_round.round_number AND r.status = 'upcoming') THEN
    RAISE EXCEPTION 'round_order' USING ERRCODE = 'P0001';
  END IF;
  IF v_from = 'upcoming' AND v_t.lineup_locked_at IS NULL THEN
    PERFORM public.golf_tournament_lock_lineup(v_t.id);
  END IF;

  UPDATE public.golf_tournament_rounds r
  SET status = p_status, status_changed_at = now()
  WHERE r.round_event_id = p_round_event_id;

  IF p_status = 'final' THEN
    INSERT INTO public.golf_tournament_result_marks (
      tournament_id, team_id, round_event_id, state, reason, snapshot, created_by)
    SELECT v_t.id, v_t.team_id, p_round_event_id, 'final', nullif(btrim(coalesce(p_reason, '')), ''),
      coalesce(jsonb_agg(jsonb_build_object(
        'player_id', pr.player_id, 'round_id', pr.round_id,
        'entered_total', pr.entered_total, 'status', pr.status)
        ORDER BY pr.player_id), '[]'::jsonb),
      (SELECT auth.uid())
    FROM public.golf_tournament_player_rounds pr
    WHERE pr.round_event_id = p_round_event_id;
  ELSIF v_from = 'final' THEN
    INSERT INTO public.golf_tournament_result_marks (
      tournament_id, team_id, round_event_id, state, reason, created_by)
    VALUES (v_t.id, v_t.team_id, p_round_event_id, 'reopened', left(btrim(p_reason), 280), (SELECT auth.uid()));
    UPDATE public.golf_tournaments t SET official_at = NULL
    WHERE t.id = v_t.id AND t.official_at IS NOT NULL;
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.golf_tournament_mark(p_id uuid, p_state text, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path = ''
AS $function$
DECLARE
  v_t public.golf_tournaments%ROWTYPE;
BEGIN
  SELECT * INTO v_t FROM public.golf_tournaments t WHERE t.id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_golf_team_coach(v_t.team_id) THEN
    RAISE EXCEPTION 'not_coach' USING ERRCODE = 'P0001';
  END IF;
  IF p_state = 'official' THEN
    IF EXISTS (
      SELECT 1 FROM public.golf_tournament_rounds r
      WHERE r.tournament_id = p_id AND r.status <> 'final') THEN
      RAISE EXCEPTION 'not_final' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.golf_tournaments t SET official_at = now() WHERE t.id = p_id;
    INSERT INTO public.golf_tournament_result_marks (
      tournament_id, team_id, state, reason, snapshot, created_by)
    SELECT p_id, v_t.team_id, 'official', nullif(btrim(coalesce(p_reason, '')), ''),
      coalesce(jsonb_agg(jsonb_build_object(
        'round_event_id', pr.round_event_id, 'player_id', pr.player_id,
        'round_id', pr.round_id, 'entered_total', pr.entered_total,
        'status', pr.status) ORDER BY pr.round_event_id, pr.player_id), '[]'::jsonb),
      (SELECT auth.uid())
    FROM public.golf_tournament_player_rounds pr
    JOIN public.golf_tournament_rounds r ON r.round_event_id = pr.round_event_id
    WHERE r.tournament_id = p_id;
  ELSIF p_state = 'reopened' THEN
    IF btrim(coalesce(p_reason, '')) = '' THEN
      RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.golf_tournaments t SET official_at = NULL WHERE t.id = p_id;
    INSERT INTO public.golf_tournament_result_marks (
      tournament_id, team_id, state, reason, created_by)
    VALUES (p_id, v_t.team_id, 'reopened', left(btrim(p_reason), 280), (SELECT auth.uid()));
  ELSE
    RAISE EXCEPTION 'invalid' USING ERRCODE = 'P0001';
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.golf_tournament_publish(p_id uuid, p_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SET search_path = ''
AS $function$
DECLARE
  v_team uuid;
  v_at timestamptz := greatest(coalesce(p_at, now()), now());
BEGIN
  SELECT t.team_id INTO v_team FROM public.golf_tournaments t WHERE t.id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_golf_team_coach(v_team) THEN
    RAISE EXCEPTION 'not_coach' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.golf_tournament_entries en WHERE en.tournament_id = p_id) THEN
    RAISE EXCEPTION 'lineup_empty' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.golf_tournaments t SET lineup_published_at = v_at WHERE t.id = p_id;
  RETURN v_at;
END $function$;

CREATE OR REPLACE FUNCTION public.golf_tournament_my_lineup(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path = ''
AS $function$
DECLARE
  v_uid       uuid := (SELECT auth.uid());
  v_team      uuid;
  v_published timestamptz;
  v_locked    timestamptz;
  v_player    uuid;
  v_role      text;
  v_slot      integer;
  v_rounds    jsonb;
BEGIN
  IF v_uid IS NULL OR p_tournament_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT t.team_id, t.lineup_published_at, t.lineup_locked_at
    INTO v_team, v_published, v_locked
    FROM public.golf_tournaments t
   WHERE t.id = p_tournament_id;

  -- Unknown tournament, or the coach has not published (or scheduled it for
  -- later): nothing to reveal.
  IF v_team IS NULL OR v_published IS NULL OR v_published > now() THEN
    RETURN NULL;
  END IF;

  -- The caller's own player row, active on this team. A coach, an outsider or
  -- another team's player gets NULL.
  SELECT gp.id
    INTO v_player
    FROM public.golf_players gp
    JOIN public.golf_team_members m ON m.player_id = gp.id
   WHERE gp.user_id = v_uid
     AND m.team_id = v_team
     AND m.status = 'active'
   LIMIT 1;
  IF v_player IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT e.role, e.slot
    INTO v_role, v_slot
    FROM public.golf_tournament_entries e
   WHERE e.tournament_id = p_tournament_id
     AND e.player_id = v_player;
  IF v_role IS NULL THEN
    v_role := 'not_travelling';
  END IF;

  WITH field AS (
    SELECT r.round_event_id, l.player_id, l.role, l.slot
      FROM public.golf_tournament_rounds r
      JOIN public.golf_tournament_round_lineups l
        ON l.round_event_id = r.round_event_id
     WHERE r.tournament_id = p_tournament_id
    UNION ALL
    SELECT r.round_event_id, e.player_id, e.role, e.slot
      FROM public.golf_tournament_rounds r
      JOIN public.golf_tournament_entries e
        ON e.tournament_id = r.tournament_id
     WHERE r.tournament_id = p_tournament_id
       AND NOT EXISTS (
         SELECT 1
           FROM public.golf_tournament_round_lineups l2
          WHERE l2.round_event_id = r.round_event_id
       )
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'round_event_id', r.round_event_id,
           'round_number', r.round_number,
           'my_role', (
             SELECT f.role
               FROM field f
              WHERE f.round_event_id = r.round_event_id
                AND f.player_id = v_player
           ),
           'my_slot', (
             SELECT f.slot
               FROM field f
              WHERE f.round_event_id = r.round_event_id
                AND f.player_id = v_player
           ),
           -- Gated on the caller's role IN THIS ROUND (the locked snapshot
           -- after a substitution, else the entries), never on the
           -- tournament-level role: a player substituted out must not keep
           -- the round's lineup, and one substituted in gets it.
           'players', CASE
             WHEN (
               SELECT f.role
                 FROM field f
                WHERE f.round_event_id = r.round_event_id
                  AND f.player_id = v_player
             ) = 'lineup' THEN
               (SELECT coalesce(
                         jsonb_agg(
                           jsonb_build_object(
                             'player_id', f.player_id, 'slot', f.slot
                           )
                           ORDER BY f.slot
                         ),
                         '[]'::jsonb
                       )
                  FROM field f
                 WHERE f.round_event_id = r.round_event_id
                   AND f.role = 'lineup')
             ELSE '[]'::jsonb
           END
         ) ORDER BY r.round_number), '[]'::jsonb)
    INTO v_rounds
    FROM public.golf_tournament_rounds r
   WHERE r.tournament_id = p_tournament_id;

  RETURN jsonb_build_object(
    'published_at', v_published,
    'locked_at', v_locked,
    'role', v_role,
    'slot', v_slot,
    'rounds', v_rounds
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.golf_tournament_create(p_payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path = ''
AS $function$
DECLARE
  v_team uuid := nullif(p_payload->>'team_id', '')::uuid;
  v_coach uuid;
  v_tz text;
  v_team_name text;
  v_id uuid;
  v_rounds jsonb := coalesce(p_payload->'rounds', '[]'::jsonb);
  v_n integer;
  v_from uuid := nullif(p_payload->>'from_event_id', '')::uuid;
  v_round jsonb;
  v_i integer := 0;
  v_event uuid;
  v_date date;
  v_tee timestamptz;
  v_name text := btrim(coalesce(p_payload->>'name', ''));
BEGIN
  IF v_team IS NULL OR NOT public.is_golf_team_coach(v_team) THEN
    RAISE EXCEPTION 'not_coach' USING ERRCODE = 'P0001';
  END IF;
  SELECT c.id INTO v_coach
  FROM public.golf_team_coach_staff s
  JOIN public.golf_coaches c ON c.id = s.coach_id
  WHERE s.team_id = v_team AND c.user_id = (SELECT auth.uid())
  LIMIT 1;
  IF v_coach IS NULL THEN
    RAISE EXCEPTION 'not_coach' USING ERRCODE = 'P0001';
  END IF;
  v_n := CASE WHEN jsonb_typeof(v_rounds) = 'array' THEN jsonb_array_length(v_rounds) ELSE 0 END;
  IF v_n < 1 OR v_n > 6 OR v_name = '' THEN
    RAISE EXCEPTION 'invalid' USING ERRCODE = 'P0001', DETAIL = 'a name and one to six rounds are required';
  END IF;
  SELECT t.timezone, t.name INTO v_tz, v_team_name FROM public.golf_teams t WHERE t.id = v_team;

  INSERT INTO public.golf_tournaments (
    team_id, name, start_date, end_date, course_id, format, players_per_team,
    counting, holes_per_round, rounds_count, event_kind, tiebreak, field_size,
    line_kind, line_value, substitutions, lock_minutes, results_url, host,
    created_by)
  VALUES (
    v_team, v_name,
    (p_payload->>'start_date')::date, (p_payload->>'end_date')::date,
    nullif(p_payload->>'course_id', '')::uuid,
    coalesce(p_payload->>'format', '5c4'),
    coalesce((p_payload->>'players_per_team')::smallint, 5),
    coalesce((p_payload->>'counting')::smallint, 4),
    coalesce((p_payload->>'holes_per_round')::smallint, 18),
    v_n,
    coalesce(p_payload->>'event_kind', 'regular'),
    coalesce(p_payload->>'tiebreak', 'ties_stand'),
    (p_payload->>'field_size')::smallint,
    nullif(p_payload->>'line_kind', ''),
    (p_payload->>'line_value')::smallint,
    coalesce((p_payload->>'substitutions')::boolean, false),
    coalesce((p_payload->>'lock_minutes')::smallint, 10),
    nullif(p_payload->>'results_url', ''),
    nullif(p_payload->>'host', ''),
    (SELECT auth.uid()))
  RETURNING id INTO v_id;

  FOR v_round IN SELECT value FROM jsonb_array_elements(v_rounds) LOOP
    v_i := v_i + 1;
    v_date := (v_round->>'date')::date;
    v_tee := nullif(v_round->>'first_tee_at', '')::timestamptz;
    IF v_i = 1 AND v_from IS NOT NULL THEN
      -- Adopt a calendar event of this team as round 1; never one that is
      -- already a tournament round.
      IF NOT EXISTS (
        SELECT 1 FROM public.golf_events e WHERE e.id = v_from AND e.team_id = v_team) THEN
        RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001', DETAIL = 'from_event_id is not an event of this team';
      END IF;
      IF EXISTS (SELECT 1 FROM public.golf_tournament_rounds r WHERE r.round_event_id = v_from) THEN
        RAISE EXCEPTION 'event_taken' USING ERRCODE = 'P0001';
      END IF;
      v_event := v_from;
    ELSE
      INSERT INTO public.golf_events (
        team_id, title, event_type, start_time, all_day, course_id, created_by)
      VALUES (
        v_team,
        v_name || ' · R' || v_i,
        'tournament',
        coalesce(v_tee, (v_date + time '12:00') AT TIME ZONE coalesce(v_tz, 'America/New_York')),
        v_tee IS NULL,
        coalesce(nullif(v_round->>'course_id', '')::uuid, nullif(p_payload->>'course_id', '')::uuid),
        v_coach)
      RETURNING id INTO v_event;
    END IF;
    INSERT INTO public.golf_tournament_rounds (
      round_event_id, tournament_id, team_id, round_number, course_id, tee_id,
      start_type, first_tee_at, event_adopted)
    VALUES (
      v_event, v_id, v_team, v_i,
      coalesce(nullif(v_round->>'course_id', '')::uuid, nullif(p_payload->>'course_id', '')::uuid),
      nullif(v_round->>'tee_id', '')::uuid,
      coalesce(nullif(v_round->>'start_type', ''), 'tee_times'),
      v_tee,
      v_i = 1 AND v_from IS NOT NULL);
  END LOOP;

  INSERT INTO public.golf_tournament_field_teams (tournament_id, team_id, name, is_us)
  VALUES (v_id, v_team, left(coalesce(v_team_name, 'Us'), 80), true);
  INSERT INTO public.golf_tournament_field_teams (
    tournament_id, team_id, name, is_b_team, same_division, seed)
  SELECT v_id, v_team, left(btrim(f->>'name'), 80),
    coalesce((f->>'is_b_team')::boolean, false),
    coalesce((f->>'same_division')::boolean, true),
    (f->>'seed')::smallint
  FROM jsonb_array_elements(coalesce(p_payload->'field_teams', '[]'::jsonb)) f
  WHERE btrim(coalesce(f->>'name', '')) <> '';

  INSERT INTO public.golf_tournament_advice_givers (tournament_id, team_id, user_id)
  SELECT DISTINCT v_id, v_team, a::uuid
  FROM jsonb_array_elements_text(coalesce(p_payload->'advice_givers', '[]'::jsonb)) a;

  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.golf_tournament_update(p_id uuid, p_payload jsonb, p_version integer)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path = ''
AS $function$
DECLARE
  v_t public.golf_tournaments%ROWTYPE;
  v_coach uuid;
  v_tz text;
  v_rounds jsonb := p_payload->'rounds';
  v_n integer;
  v_round jsonb;
  v_i integer := 0;
  v_event uuid;
  v_date date;
  v_tee timestamptz;
  v_course uuid;
  v_gone record;
  v_name text;
BEGIN
  SELECT * INTO v_t FROM public.golf_tournaments t WHERE t.id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_golf_team_coach(v_t.team_id) THEN
    RAISE EXCEPTION 'not_coach' USING ERRCODE = 'P0001';
  END IF;
  IF p_version IS NULL OR v_t.version <> p_version THEN
    RAISE EXCEPTION 'stale' USING ERRCODE = 'P0001',
      DETAIL = format('version is %s, the edit was made on %s', v_t.version, p_version);
  END IF;
  v_name := CASE WHEN p_payload ? 'name' THEN btrim(p_payload->>'name') ELSE v_t.name END;
  IF coalesce(v_name, '') = '' THEN
    RAISE EXCEPTION 'invalid' USING ERRCODE = 'P0001', DETAIL = 'a name is required';
  END IF;

  IF v_rounds IS NOT NULL THEN
    v_n := CASE WHEN jsonb_typeof(v_rounds) = 'array' THEN jsonb_array_length(v_rounds) ELSE 0 END;
    IF v_n < 1 OR v_n > 6 THEN
      RAISE EXCEPTION 'invalid' USING ERRCODE = 'P0001', DETAIL = 'one to six rounds are required';
    END IF;
    -- Rounds past the new count go only when nothing was played or scored.
    FOR v_gone IN
      SELECT r.round_event_id, r.status, r.event_adopted
      FROM public.golf_tournament_rounds r
      WHERE r.tournament_id = p_id AND r.round_number > v_n
    LOOP
      IF v_gone.status <> 'upcoming' OR EXISTS (
        SELECT 1 FROM public.golf_tournament_player_rounds pr
        WHERE pr.round_event_id = v_gone.round_event_id
          AND (pr.round_id IS NOT NULL OR pr.entered_total IS NOT NULL)) THEN
        RAISE EXCEPTION 'round_has_scores' USING ERRCODE = 'P0001';
      END IF;
      DELETE FROM public.golf_tournament_rounds r WHERE r.round_event_id = v_gone.round_event_id;
      IF NOT v_gone.event_adopted THEN
        DELETE FROM public.golf_events e WHERE e.id = v_gone.round_event_id;
      END IF;
    END LOOP;
  END IF;

  UPDATE public.golf_tournaments t SET
    name = v_name,
    start_date = coalesce((p_payload->>'start_date')::date, t.start_date),
    end_date = coalesce((p_payload->>'end_date')::date, t.end_date),
    course_id = CASE WHEN p_payload ? 'course_id' THEN nullif(p_payload->>'course_id', '')::uuid ELSE t.course_id END,
    format = coalesce(p_payload->>'format', t.format),
    players_per_team = coalesce((p_payload->>'players_per_team')::smallint, t.players_per_team),
    counting = coalesce((p_payload->>'counting')::smallint, t.counting),
    holes_per_round = coalesce((p_payload->>'holes_per_round')::smallint, t.holes_per_round),
    rounds_count = coalesce(v_n, t.rounds_count),
    event_kind = coalesce(p_payload->>'event_kind', t.event_kind),
    tiebreak = coalesce(p_payload->>'tiebreak', t.tiebreak),
    field_size = CASE WHEN p_payload ? 'field_size' THEN (p_payload->>'field_size')::smallint ELSE t.field_size END,
    line_kind = CASE WHEN p_payload ? 'line_kind' THEN nullif(p_payload->>'line_kind', '') ELSE t.line_kind END,
    line_value = CASE WHEN p_payload ? 'line_value' THEN (p_payload->>'line_value')::smallint ELSE t.line_value END,
    substitutions = coalesce((p_payload->>'substitutions')::boolean, t.substitutions),
    lock_minutes = coalesce((p_payload->>'lock_minutes')::smallint, t.lock_minutes),
    results_url = CASE WHEN p_payload ? 'results_url' THEN nullif(p_payload->>'results_url', '') ELSE t.results_url END,
    host = CASE WHEN p_payload ? 'host' THEN nullif(p_payload->>'host', '') ELSE t.host END
  WHERE t.id = p_id;

  IF v_rounds IS NOT NULL THEN
    -- P-5's guard (040000) locks a round event's title, place and course
    -- unless the transaction marks itself as a tournament write. 040100's
    -- sync triggers have already moved the title and course by the time the
    -- UPDATE below runs; marking the write lets it through and keeps P-14's
    -- change marks from calling it a rename. Cleared after the loop.
    PERFORM set_config('helm.tournament_write', 'rounds', true);
    SELECT tm.timezone INTO v_tz FROM public.golf_teams tm WHERE tm.id = v_t.team_id;
    SELECT c.id INTO v_coach
    FROM public.golf_team_coach_staff s
    JOIN public.golf_coaches c ON c.id = s.coach_id
    WHERE s.team_id = v_t.team_id AND c.user_id = (SELECT auth.uid())
    LIMIT 1;
    FOR v_round IN SELECT value FROM jsonb_array_elements(v_rounds) LOOP
      v_i := v_i + 1;
      v_date := (v_round->>'date')::date;
      v_tee := nullif(v_round->>'first_tee_at', '')::timestamptz;
      v_course := coalesce(
        nullif(v_round->>'course_id', '')::uuid,
        nullif(p_payload->>'course_id', '')::uuid,
        v_t.course_id
      );
      SELECT r.round_event_id INTO v_event
      FROM public.golf_tournament_rounds r
      WHERE r.tournament_id = p_id AND r.round_number = v_i;
      IF FOUND THEN
        UPDATE public.golf_tournament_rounds r SET
          course_id = v_course,
          tee_id = nullif(v_round->>'tee_id', '')::uuid,
          start_type = coalesce(nullif(v_round->>'start_type', ''), r.start_type),
          first_tee_at = v_tee
        WHERE r.round_event_id = v_event;
        -- end_time moves with start_time and keeps the event's own length, so a calendar-made all-day
        -- round (end = start at T00:00Z) never ends before its new noon start (golf_events_end_after_start).
        UPDATE public.golf_events e SET
          start_time = coalesce(v_tee, (v_date + time '12:00') AT TIME ZONE coalesce(v_tz, 'America/New_York')),
          end_time = CASE WHEN e.end_time IS NULL THEN NULL
                          ELSE coalesce(v_tee, (v_date + time '12:00') AT TIME ZONE coalesce(v_tz, 'America/New_York'))
                               + greatest(e.end_time - e.start_time, interval '0') END,
          all_day = v_tee IS NULL,
          course_id = v_course,
          title = CASE WHEN e.event_type = 'tournament' THEN v_name || ' · R' || v_i ELSE e.title END
        WHERE e.id = v_event;
      ELSE
        INSERT INTO public.golf_events (
          team_id, title, event_type, start_time, all_day, course_id, created_by)
        VALUES (
          v_t.team_id, v_name || ' · R' || v_i, 'tournament',
          coalesce(v_tee, (v_date + time '12:00') AT TIME ZONE coalesce(v_tz, 'America/New_York')),
          v_tee IS NULL, v_course, v_coach)
        RETURNING id INTO v_event;
        INSERT INTO public.golf_tournament_rounds (
          round_event_id, tournament_id, team_id, round_number, course_id,
          tee_id, start_type, first_tee_at)
        VALUES (
          v_event, p_id, v_t.team_id, v_i, v_course,
          nullif(v_round->>'tee_id', '')::uuid,
          coalesce(nullif(v_round->>'start_type', ''), 'tee_times'), v_tee);
      END IF;
    END LOOP;
    PERFORM set_config('helm.tournament_write', '', true);
  END IF;

  RETURN (SELECT t.version FROM public.golf_tournaments t WHERE t.id = p_id);
END $function$;

REVOKE ALL ON FUNCTION public.golf_tournament_my_lineup(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_tournament_my_lineup(uuid) TO authenticated;

alter table public.golf_tournaments drop column if exists lineup_published_entries;
