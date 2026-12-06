-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- A player may write only their own reply on golf_event_attendance (calendar
-- audit 2026-12-03, F1; owner decision Q3 taken as the recommended default).
-- Players may be minors.
--
-- WHAT IS WRONG TODAY. golf_event_attendance_update_coach_or_player has no
-- WITH CHECK and `authenticated` holds UPDATE on every column, and
-- golf_event_attendance_insert_self checks only that the row is the caller's.
-- A signed-in player can therefore, straight through PostgREST:
--   * insert their own row already marked present and checked in;
--   * change attendance_status to late, or checked_in, on a past event;
--   * change their reply after the event started or the RSVP deadline passed
--     (the locks live only in the server action, rsvp.ts updateRSVP).
-- Those marks feed the practice-hours log and the attendance report. Proven on
-- staging with a player JWT (audit F1: insert 201, patch 200). Writing another
-- player's row, or a row for a meeting the player cannot see, was already
-- refused.
--
-- WHY A TRIGGER, NOT COLUMN GRANTS. Coaches write attendance_status,
-- checked_in and checked_in_at through their own session (attendance.ts uses
-- the request client), which is the same `authenticated` role. Revoking those
-- columns from `authenticated` would stop the coach too. The trigger tells the
-- two apart by is_golf_team_coach(event team).
--
-- WHAT CHANGES. One BEFORE INSERT OR UPDATE row trigger,
-- helm_private.golf_event_attendance_player_guard():
--   * No auth.uid() (service role, migrations, SQL editor) and any coach of the
--     event's team: unchanged, nothing is refused.
--   * A player INSERT: attendance_status, checked_in, checked_in_at, notes and
--     notified_at are forced to their defaults (a player cannot seed a mark),
--     status must be one a player may choose, and the reply lock applies.
--   * A player UPDATE: event_id, player_id, attendance_status, checked_in,
--     checked_in_at, notes and notified_at must not change; a change to status
--     or rsvp_at must be one a player may choose and the reply lock applies.
--     An update that changes none of those is let through.
--   * The reply lock is the one rsvp.ts updateRSVP applies: refused when the
--     event is cancelled, has started (an all-day event 24 hours after its
--     stored UTC midnight), or its rsvp_deadline has passed.
-- `notes` is the coach's note about the player (attendance.ts writes it, the
-- player reads only their own), so a player may not write it. The owner
-- decision listed notes as writable; no player screen or action writes it, and
-- letting a player rewrite a coach's note is the opposite of that scoping.
-- 'excused' and 'unexcused' stay coach-only statuses.
--
-- A PostgREST upsert (ON CONFLICT DO UPDATE) fires the INSERT trigger on the
-- proposed row and then the UPDATE trigger, so the player's reply still goes
-- through before the lock and is refused after it.
--
-- The UPDATE policy also gets a WITH CHECK equal to its USING, so a player's
-- update cannot hand the row to someone else.
--
-- CODE ORDER. Nothing in the app calls this; the app's own locks run first and
-- are unchanged. Applying or rolling this back needs no deploy.
--
-- ROLLBACK: supabase/rollbacks/
-- ROLLBACK: 20261203120000_golf_event_attendance_player_guard.rollback.sql
-- ROLLBACK: drops the trigger and function and restores the update policy
-- ROLLBACK: without its WITH CHECK.
--
-- VERIFY: select 1 from pg_trigger where tgrelid =
-- VERIFY: 'public.golf_event_attendance'::regclass
-- VERIFY: and tgname = 'golf_event_attendance_player_guard'
-- VERIFY: and not tgisinternal;
-- VERIFY: select 1 from pg_policies where tablename = 'golf_event_attendance'
-- VERIFY: and policyname = 'golf_event_attendance_update_coach_or_player'
-- VERIFY: and with_check is not null;

set local lock_timeout = '3s';

create or replace function helm_private.golf_event_attendance_player_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_event record;
    v_started timestamptz;
    v_choosable constant text[] := array[
        'pending', 'accepted', 'declined', 'tentative',
        'attending', 'not_attending', 'maybe'
    ];
begin
    -- Service role, migrations and the SQL editor carry no user.
    if auth.uid() is null then
        return new;
    end if;

    select e.team_id, e.start_time, e.all_day, e.status, e.rsvp_deadline
    into v_event
    from public.golf_events as e
    where e.id = new.event_id;

    -- An unknown event is refused by the foreign key; nothing to judge here.
    if not found then
        return new;
    end if;

    if public.is_golf_team_coach(v_event.team_id) then
        return new;
    end if;

    if tg_op = 'INSERT' then
        new.attendance_status := null;
        new.checked_in := false;
        new.checked_in_at := null;
        new.notes := null;
        new.notified_at := null;
        if new.status is not null and not (new.status = any (v_choosable)) then
            raise exception 'golf_event_attendance: a player cannot set status %', new.status
                using errcode = '42501';
        end if;
    else
        if
            new.event_id is distinct from old.event_id
            or new.player_id is distinct from old.player_id
            or new.attendance_status is distinct from old.attendance_status
            or new.checked_in is distinct from old.checked_in
            or new.checked_in_at is distinct from old.checked_in_at
            or new.notes is distinct from old.notes
            or new.notified_at is distinct from old.notified_at
        then
            raise exception 'golf_event_attendance: a player can change only their own reply'
                using errcode = '42501';
        end if;
        if
            new.status is not distinct from old.status
            and new.rsvp_at is not distinct from old.rsvp_at
        then
            return new;
        end if;
        if new.status is not null and not (new.status = any (v_choosable)) then
            raise exception 'golf_event_attendance: a player cannot set status %', new.status
                using errcode = '42501';
        end if;
        if old.status is not null and not (old.status = any (v_choosable)) then
            raise exception 'golf_event_attendance: a coach set this status; a player cannot change it'
                using errcode = '42501';
        end if;
    end if;

    -- The reply lock, as rsvp.ts updateRSVP applies it.
    if v_event.status = 'cancelled' then
        raise exception 'golf_event_attendance: the event is cancelled'
            using errcode = '42501';
    end if;
    v_started := case
        when v_event.start_time is null then null
        when v_event.all_day then v_event.start_time + interval '24 hours'
        else v_event.start_time
    end;
    if v_started is not null and v_started <= now() then
        raise exception 'golf_event_attendance: the event has started'
            using errcode = '42501';
    end if;
    if v_event.rsvp_deadline is not null and v_event.rsvp_deadline < now() then
        raise exception 'golf_event_attendance: the RSVP deadline has passed'
            using errcode = '42501';
    end if;

    return new;
end;
$$;

alter function helm_private.golf_event_attendance_player_guard()
owner to postgres;

revoke all on function helm_private.golf_event_attendance_player_guard()
from public, anon, authenticated;

drop trigger if exists golf_event_attendance_player_guard
on public.golf_event_attendance;

create trigger golf_event_attendance_player_guard
before insert or update on public.golf_event_attendance
for each row execute function helm_private.golf_event_attendance_player_guard();

drop policy if exists golf_event_attendance_update_coach_or_player
on public.golf_event_attendance;

create policy golf_event_attendance_update_coach_or_player
on public.golf_event_attendance
for update
using (
    exists (
        select 1
        from public.golf_events as e
        where
            e.id = golf_event_attendance.event_id
            and (
                public.is_golf_team_coach(e.team_id)
                or (
                    public.is_golf_team_player(e.team_id)
                    and golf_event_attendance.player_id in (
                        select gp.id
                        from public.golf_players as gp
                        where gp.user_id = (select auth.uid())
                    )
                )
            )
    )
)
with check (
    exists (
        select 1
        from public.golf_events as e
        where
            e.id = golf_event_attendance.event_id
            and (
                public.is_golf_team_coach(e.team_id)
                or (
                    public.is_golf_team_player(e.team_id)
                    and golf_event_attendance.player_id in (
                        select gp.id
                        from public.golf_players as gp
                        where gp.user_id = (select auth.uid())
                    )
                )
            )
    )
);
