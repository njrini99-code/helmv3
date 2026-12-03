-- STATUS: WRITTEN — HOLD — NOT APPLIED
-- P016 Clubhouse Tournaments: the results-integrity fixes from the
-- 2026-12-01 Tournaments audit (bugs 1, 2, 3, 4, 6, 7 and 8; business rules
-- T1, T3, T4, T5, T6, T11 and T13). Registered in supabase/migrations/HELD.md.
-- Apply: npm run db:apply -- \
--   supabase/migrations/20261202130000_golf_tournament_results_integrity.sql
-- No BEGIN/COMMIT (db:apply wraps it).
--
-- ORDER: after every earlier golf_tournament migration (all applied). The app
-- may ship before or after it:
--   * old app + this file: a coach's score note is moved to the coach-only
--     table by the trigger below (nothing is refused for carrying a note);
--     score writes on a final round are refused with P0001 'round_closed',
--     which the old app shows as its generic refusal.
--   * new app before this file: the new actions read the new refusal codes
--     and fall back to "not set up" for the missing note table and the
--     'cancelled' round state (the check constraint refuses it).
--
-- WHAT IT DOES
--   1. Substitutions on by default (bug 1, T1): golf_tournaments.substitutions
--      defaults to true, golf_tournament_create defaults it to true, and every
--      event that is not official is backfilled to true (no screen ever set it,
--      so no coach chose false).
--   2. A "cancelled, doesn't count" round state (bug 8, T6): 'cancelled' joins
--      golf_tournament_rounds.status, and result marks gain a 'cancelled'
--      state. golf_tournament_set_round_status:
--        upcoming | live | suspended_* -> cancelled, with a reason;
--        cancelled -> live, with a reason (a 'reopened' mark);
--        leaving upcoming locks the lineup only for live or final, so
--        cancelling an unplayed round never locks the lineup.
--      golf_tournament_mark('official') ignores cancelled rounds (this state
--      and calendar-cancelled round days) and needs at least one final round.
--   3. Scores freeze on a final, cancelled or official round (bug 2, T4, T5):
--      BEFORE INSERT/UPDATE/DELETE on golf_tournament_player_rounds refuses
--      P0001 'official' when the event is official and 'round_closed' when the
--      round is final or cancelled. Writes made by a cascade (pg_trigger_depth
--      > 1: a player or golf round removed, ON DELETE SET NULL) still pass.
--      "Reopen round" (final -> live, reason required) is the way back; it
--      already writes a 'reopened' mark and clears official.
--      The player's linked GolfHelm round is the card, so BEFORE INSERT/UPDATE/
--      DELETE on golf_holes refuses the same two codes for a round linked to a
--      final or cancelled tournament round or an official event (the app
--      already refuses the same in tournaments-holes.ts, T4; the player's own
--      round was the one door left open). The same trigger function guards
--      golf_shots (both tables carry round_id). A hole or shot written once
--      Reopen round has put the round back to live passes.
--   4. Score notes are coach-only (bug 6, T13): a new table
--      golf_tournament_score_notes (coach and admin read, coach writes) holds
--      them; existing notes move there and golf_tournament_player_rounds.note
--      is kept NULL by a trigger (a note an older app writes is moved, not
--      refused). Teammates can still read final rows' status (WD/DQ), which the
--      team math needs, but never the reason.
--   5. Published lineup snapshot (bug 4, T3): golf_tournaments gains
--      lineup_published_entries (jsonb). golf_tournament_publish stores the
--      entries it publishes; golf_tournament_my_lineup reads that snapshot (the
--      locked round lineups once they exist), so a draft saved after publishing
--      reaches no player until the coach publishes again. Already published
--      events are backfilled from their current entries.
--   6. Our own field row (bug 3, T9): a deferred constraint trigger inserts the
--      is_us golf_tournament_field_teams row for any tournament that ends its
--      transaction without one (golf_tournament_create_from_calendar never made
--      it). Existing events are backfilled.
--   7. Time zone (bug 7, T11): golf_tournament_create and golf_tournament_update
--      read public.golf_team_timezone(team) (golf_team_settings.timezone, as the
--      loaders and the calendar RPCs do) instead of golf_teams.timezone.
--
-- SECURITY: the three new trigger functions and golf_tournament_my_lineup are
-- SECURITY DEFINER with search_path = '' and fully qualified names; none is
-- executable by anon or authenticated (my_lineup keeps its authenticated
-- grant). The RPCs stay SECURITY INVOKER.
--
-- Risk: MEDIUM. Adds two check-constraint values, one table, one column and
-- three triggers; replaces six functions; backfills substitutions, the field
-- row, the publish snapshot and moves notes. Small tables (one row per event,
-- round or player round).
--
-- ROLLBACK:
--   supabase/rollbacks/20261202130000_golf_tournament_results_integrity.rollback.sql
--
-- VERIFY: select 1 where to_regclass('public.golf_tournament_score_notes') is not null;
-- VERIFY: select 1 from pg_trigger where tgname = 'golf_tpr_a_freeze' and not tgisinternal;
-- VERIFY: select 1 from pg_trigger where tgname = 'golf_tpr_b_note_private' and not tgisinternal;
-- VERIFY: select 1 from pg_trigger where tgname = 'golf_tournaments_us_row' and not tgisinternal;
-- VERIFY: select 1 from information_schema.columns where table_name = 'golf_tournaments' and column_name = 'lineup_published_entries';
-- VERIFY: select 1 where not exists (select 1 from public.golf_tournament_player_rounds where note is not null);

set local lock_timeout = '3s';

-- ── 1. Substitutions on by default ───────────────────────────────────────────
alter table public.golf_tournaments alter column substitutions set default true;
update public.golf_tournaments
set substitutions = true
where not substitutions and official_at is null;

-- ── 2. The cancelled round state ─────────────────────────────────────────────
alter table public.golf_tournament_rounds
drop constraint if exists golf_tournament_rounds_status_check;
-- The rewritten checks only add a value ('cancelled'), so every existing row
-- passes; both tables hold one row per round or per result mark, so the
-- validating scan holds the lock for milliseconds. NOT VALID would buy nothing
-- inside this one transaction.
alter table public.golf_tournament_rounds
-- squawk-ignore constraint-missing-not-valid
add constraint golf_tournament_rounds_status_check check (
    status in (
        'upcoming', 'live', 'suspended_weather', 'suspended_other', 'final',
        'cancelled'
    )
);
alter table public.golf_tournament_result_marks
drop constraint if exists golf_tournament_result_marks_state_check;
alter table public.golf_tournament_result_marks
-- squawk-ignore constraint-missing-not-valid
add constraint golf_tournament_result_marks_state_check check (
    state in ('final', 'official', 'reopened', 'cancelled')
);

-- ── 4. Coach-only score notes (before the freeze trigger: the move below
-- updates rows of final rounds) ──────────────────────────────────────────────
create table if not exists public.golf_tournament_score_notes (
    round_event_id uuid not null,
    team_id uuid not null,
    player_id uuid not null
    references public.golf_players (id) on delete cascade,
    note text not null check (char_length(note) between 1 and 280),
    updated_by uuid references auth.users (id) on delete set null,
    updated_at timestamptz not null default now(),
    primary key (round_event_id, player_id),
    foreign key (round_event_id, team_id)
    references public.golf_tournament_rounds (round_event_id, team_id)
    on delete cascade
);
alter table public.golf_tournament_score_notes enable row level security;
revoke all on public.golf_tournament_score_notes from anon;
create index if not exists golf_tournament_score_notes_team_idx
on public.golf_tournament_score_notes (team_id);

drop policy if exists golf_tsn_select on public.golf_tournament_score_notes;
create policy golf_tsn_select on public.golf_tournament_score_notes
for select to authenticated
using (public.is_golf_team_coach(team_id) or public.is_admin());
drop policy if exists golf_tsn_coach_write
on public.golf_tournament_score_notes;
create policy golf_tsn_coach_write on public.golf_tournament_score_notes
for all to authenticated
using (public.is_golf_team_coach(team_id))
with check (public.is_golf_team_coach(team_id));

insert into public.golf_tournament_score_notes (
    round_event_id, team_id, player_id, note, updated_by, updated_at
)
select
    pr.round_event_id,
    pr.team_id,
    pr.player_id,
    pr.note,
    pr.updated_by,
    pr.updated_at
from public.golf_tournament_player_rounds as pr
where btrim(coalesce(pr.note, '')) <> ''
on conflict (round_event_id, player_id) do nothing;
update public.golf_tournament_player_rounds
set note = null
where note is not null;

-- Keeps golf_tournament_player_rounds.note NULL: a coach's note (an older app
-- still sends one) moves to the coach-only table; anyone else's is dropped.
create or replace function helm_private.tournament_score_note_private()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
BEGIN
  IF NEW.note IS NOT NULL THEN
    IF btrim(NEW.note) <> '' AND public.is_golf_team_coach(NEW.team_id) THEN
      INSERT INTO public.golf_tournament_score_notes (round_event_id, team_id, player_id, note, updated_by, updated_at)
      VALUES (NEW.round_event_id, NEW.team_id, NEW.player_id, left(btrim(NEW.note), 280), (SELECT auth.uid()), pg_catalog.now())
      ON CONFLICT (round_event_id, player_id) DO UPDATE
        SET note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    END IF;
    NEW.note := NULL;
  END IF;
  RETURN NEW;
END $$;
revoke all on function helm_private.tournament_score_note_private()
from public, anon, authenticated;

-- ── 3. The score freeze ──────────────────────────────────────────────────────
create or replace function helm_private.guard_tournament_score_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
DECLARE
  v_round uuid;
  v_status text;
  v_official timestamptz;
BEGIN
  -- A cascade (a player or GolfHelm round removed, ON DELETE SET NULL) is not
  -- a score write: it must never be blocked by a frozen round.
  IF pg_catalog.pg_trigger_depth() > 1 THEN
    RETURN coalesce(NEW, OLD);
  END IF;
  IF TG_OP = 'DELETE' THEN v_round := OLD.round_event_id; ELSE v_round := NEW.round_event_id; END IF;
  SELECT r.status, t.official_at INTO v_status, v_official
  FROM public.golf_tournament_rounds r
  JOIN public.golf_tournaments t ON t.id = r.tournament_id
  WHERE r.round_event_id = v_round;
  IF NOT FOUND THEN
    RETURN coalesce(NEW, OLD);
  END IF;
  IF v_official IS NOT NULL THEN
    RAISE EXCEPTION 'official' USING ERRCODE = 'P0001',
      DETAIL = 'the results are official; reopen a round first';
  END IF;
  IF v_status IN ('final', 'cancelled') THEN
    RAISE EXCEPTION 'round_closed' USING ERRCODE = 'P0001',
      DETAIL = format('the round is %s; reopen it first', v_status);
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;
revoke all on function helm_private.guard_tournament_score_write()
from public, anon, authenticated;

-- Same timing fires in name order: the freeze (a_) before the note move (b_).
drop trigger if exists golf_tpr_a_freeze
on public.golf_tournament_player_rounds;
create trigger golf_tpr_a_freeze
before insert or update or delete on public.golf_tournament_player_rounds
for each row execute function helm_private.guard_tournament_score_write();
drop trigger if exists golf_tpr_b_note_private
on public.golf_tournament_player_rounds;
create trigger golf_tpr_b_note_private
before insert or update on public.golf_tournament_player_rounds
for each row execute function helm_private.tournament_score_note_private();

-- The linked GolfHelm round is the card: its holes and shots freeze with the
-- tournament round (the same two refusals as the score freeze above).
create or replace function helm_private.guard_tournament_linked_holes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
DECLARE
  v_old uuid;
  v_new uuid;
  v_status text;
  v_official timestamptz;
BEGIN
  -- A cascade (a golf round removed, ON DELETE CASCADE) is not a score write.
  IF pg_catalog.pg_trigger_depth() > 1 THEN
    RETURN coalesce(NEW, OLD);
  END IF;
  v_old := CASE WHEN TG_OP <> 'INSERT' THEN OLD.round_id END;
  v_new := CASE WHEN TG_OP <> 'DELETE' THEN NEW.round_id END;
  SELECT r.status, t.official_at INTO v_status, v_official
  FROM public.golf_tournament_player_rounds pr
  JOIN public.golf_tournament_rounds r ON r.round_event_id = pr.round_event_id
  JOIN public.golf_tournaments t ON t.id = r.tournament_id
  WHERE pr.round_id IN (v_old, v_new)
    AND (t.official_at IS NOT NULL OR r.status IN ('final', 'cancelled'))
  ORDER BY (t.official_at IS NULL)
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN coalesce(NEW, OLD);
  END IF;
  IF v_official IS NOT NULL THEN
    RAISE EXCEPTION 'official' USING ERRCODE = 'P0001',
      DETAIL = 'the results are official; reopen a round first';
  END IF;
  RAISE EXCEPTION 'round_closed' USING ERRCODE = 'P0001',
    DETAIL = format('the round is %s; reopen it first', v_status);
END $$;
revoke all on function helm_private.guard_tournament_linked_holes()
from public, anon, authenticated;

drop trigger if exists golf_holes_tournament_freeze on public.golf_holes;
create trigger golf_holes_tournament_freeze
before insert or update or delete on public.golf_holes
for each row execute function helm_private.guard_tournament_linked_holes();

drop trigger if exists golf_shots_tournament_freeze on public.golf_shots;
create trigger golf_shots_tournament_freeze
before insert or update or delete on public.golf_shots
for each row execute function helm_private.guard_tournament_linked_holes();

-- ── 2b. Round status: cancelled, and no lock for a cancelled round ───────────
create or replace function public.golf_tournament_set_round_status(
    p_round_event_id uuid, p_status text, p_reason text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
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
    WHEN v_from = 'upcoming' THEN p_status IN ('live', 'final', 'cancelled')
    WHEN v_from = 'live' THEN p_status IN ('suspended_weather', 'suspended_other', 'final', 'cancelled')
    WHEN v_from IN ('suspended_weather', 'suspended_other') THEN p_status IN ('live', 'final', 'cancelled')
    WHEN v_from IN ('final', 'cancelled') THEN p_status = 'live'
    ELSE false
  END;
  IF NOT coalesce(v_ok, false) THEN
    RAISE EXCEPTION 'bad_transition' USING ERRCODE = 'P0001',
      DETAIL = format('%s -> %s', v_from, p_status);
  END IF;
  IF (v_from IN ('final', 'cancelled') OR p_status = 'cancelled')
     AND btrim(coalesce(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'reason_required' USING ERRCODE = 'P0001';
  END IF;
  IF v_from = 'upcoming' AND p_status IN ('live', 'final') AND EXISTS (
    SELECT 1 FROM public.golf_tournament_rounds r
    WHERE r.tournament_id = v_round.tournament_id
      AND r.round_number < v_round.round_number AND r.status = 'upcoming') THEN
    RAISE EXCEPTION 'round_order' USING ERRCODE = 'P0001';
  END IF;
  IF v_from = 'upcoming' AND p_status IN ('live', 'final') AND v_t.lineup_locked_at IS NULL THEN
    PERFORM public.golf_tournament_lock_lineup(v_t.id);
  END IF;

  UPDATE public.golf_tournament_rounds r
  SET status = p_status, status_changed_at = now()
  WHERE r.round_event_id = p_round_event_id;

  IF p_status IN ('final', 'cancelled') THEN
    INSERT INTO public.golf_tournament_result_marks (
      tournament_id, team_id, round_event_id, state, reason, snapshot, created_by)
    SELECT v_t.id, v_t.team_id, p_round_event_id, p_status, left(nullif(btrim(coalesce(p_reason, '')), ''), 280),
      coalesce(jsonb_agg(jsonb_build_object(
        'player_id', pr.player_id, 'round_id', pr.round_id,
        'entered_total', pr.entered_total, 'status', pr.status)
        ORDER BY pr.player_id), '[]'::jsonb),
      (SELECT auth.uid())
    FROM public.golf_tournament_player_rounds pr
    WHERE pr.round_event_id = p_round_event_id;
  ELSIF v_from IN ('final', 'cancelled') THEN
    INSERT INTO public.golf_tournament_result_marks (
      tournament_id, team_id, round_event_id, state, reason, created_by)
    VALUES (v_t.id, v_t.team_id, p_round_event_id, 'reopened', left(btrim(p_reason), 280), (SELECT auth.uid()));
    UPDATE public.golf_tournaments t SET official_at = NULL
    WHERE t.id = v_t.id AND t.official_at IS NOT NULL;
  END IF;
END $$;

-- ── 2c. Official ignores cancelled rounds ────────────────────────────────────
create or replace function public.golf_tournament_mark(
    p_id uuid, p_state text, p_reason text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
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
    -- Every round that counts is final: a cancelled round (this state, or a
    -- round day cancelled on the calendar) does not count; one final at least.
    IF EXISTS (
      SELECT 1 FROM public.golf_tournament_rounds r
      JOIN public.golf_events e ON e.id = r.round_event_id
      WHERE r.tournament_id = p_id
        AND r.status NOT IN ('final', 'cancelled')
        AND e.status IS DISTINCT FROM 'cancelled')
    OR NOT EXISTS (
      SELECT 1 FROM public.golf_tournament_rounds r
      WHERE r.tournament_id = p_id AND r.status = 'final') THEN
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
END $$;

-- ── 5. The published lineup snapshot ─────────────────────────────────────────
alter table public.golf_tournaments
add column if not exists lineup_published_entries jsonb;
update public.golf_tournaments t
set lineup_published_entries = coalesce((
    select
        jsonb_agg(
            jsonb_build_object(
                'player_id', en.player_id, 'role', en.role, 'slot', en.slot
            )
            order by en.player_id
        )
    from public.golf_tournament_entries as en
    where en.tournament_id = t.id
), '[]'::jsonb)
where t.lineup_published_at is not null and t.lineup_published_entries is null;

create or replace function public.golf_tournament_publish(
    p_id uuid, p_at timestamptz default null
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
DECLARE
  v_team uuid;
  v_at timestamptz := greatest(coalesce(p_at, now()), now());
  v_entries jsonb;
BEGIN
  SELECT t.team_id INTO v_team FROM public.golf_tournaments t WHERE t.id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_golf_team_coach(v_team) THEN
    RAISE EXCEPTION 'not_coach' USING ERRCODE = 'P0001';
  END IF;
  SELECT jsonb_agg(jsonb_build_object('player_id', en.player_id, 'role', en.role, 'slot', en.slot) ORDER BY en.player_id)
  INTO v_entries
  FROM public.golf_tournament_entries en WHERE en.tournament_id = p_id;
  IF v_entries IS NULL THEN
    RAISE EXCEPTION 'lineup_empty' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.golf_tournaments t
  SET lineup_published_at = v_at, lineup_published_entries = v_entries
  WHERE t.id = p_id;
  RETURN v_at;
END $$;

CREATE OR REPLACE FUNCTION public.golf_tournament_my_lineup(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
STABLE
SECURITY DEFINER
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
  v_pub       jsonb;
BEGIN
  IF v_uid IS NULL OR p_tournament_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT t.team_id, t.lineup_published_at, t.lineup_locked_at, t.lineup_published_entries
    INTO v_team, v_published, v_locked, v_pub
    FROM public.golf_tournaments t
   WHERE t.id = p_tournament_id;

  -- Unknown tournament, or the coach has not published (or scheduled it for
  -- later): nothing to reveal.
  IF v_team IS NULL OR v_published IS NULL OR v_published > pg_catalog.now() THEN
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

  -- What the coach PUBLISHED, not the live draft (a draft saved after
  -- publishing reaches nobody until the next publish). An event with no
  -- snapshot (published before 20261202130000 and not backfilled) falls back
  -- to the live entries, as before.
  IF v_pub IS NULL THEN
    SELECT jsonb_agg(jsonb_build_object('player_id', en.player_id, 'role', en.role, 'slot', en.slot))
      INTO v_pub
      FROM public.golf_tournament_entries en
     WHERE en.tournament_id = p_tournament_id;
  END IF;
  v_pub := coalesce(v_pub, '[]'::jsonb);

  SELECT e.role, e.slot
    INTO v_role, v_slot
    FROM jsonb_to_recordset(v_pub) AS e(player_id uuid, role text, slot integer)
   WHERE e.player_id = v_player;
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
      CROSS JOIN jsonb_to_recordset(v_pub) AS e(player_id uuid, role text, slot integer)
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

REVOKE ALL ON FUNCTION public.golf_tournament_my_lineup(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.golf_tournament_my_lineup(uuid) TO authenticated;


-- ── 6. Our own field row ─────────────────────────────────────────────────────
create or replace function helm_private.ensure_tournament_us_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
BEGIN
  INSERT INTO public.golf_tournament_field_teams (tournament_id, team_id, name, is_us)
  SELECT t.id, t.team_id, left(coalesce(nullif(btrim(gt.name), ''), 'Us'), 80), true
  FROM public.golf_tournaments t
  LEFT JOIN public.golf_teams gt ON gt.id = t.team_id
  WHERE t.id = NEW.id
    AND NOT EXISTS (
      SELECT 1 FROM public.golf_tournament_field_teams f
      WHERE f.tournament_id = t.id AND f.is_us);
  RETURN NULL;
END $$;
revoke all on function helm_private.ensure_tournament_us_row()
from public, anon, authenticated;

drop trigger if exists golf_tournaments_us_row on public.golf_tournaments;
create constraint trigger golf_tournaments_us_row
after insert on public.golf_tournaments
deferrable initially deferred
for each row execute function helm_private.ensure_tournament_us_row();

insert into public.golf_tournament_field_teams (
    tournament_id, team_id, name, is_us
)
select
    t.id,
    t.team_id,
    left(coalesce(nullif(btrim(gt.name), ''), 'Us'), 80),
    true
from public.golf_tournaments as t
left join public.golf_teams as gt on t.team_id = gt.id
where not exists (
    select 1 from public.golf_tournament_field_teams as f
    where f.tournament_id = t.id and f.is_us
);

-- ── 1b and 7. Create and update: substitutions on, the team's settings zone ──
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
  SELECT t.name INTO v_team_name FROM public.golf_teams t WHERE t.id = v_team;
  v_tz := public.golf_team_timezone(v_team);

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
    coalesce((p_payload->>'substitutions')::boolean, true),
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
    v_tz := public.golf_team_timezone(v_t.team_id);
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
