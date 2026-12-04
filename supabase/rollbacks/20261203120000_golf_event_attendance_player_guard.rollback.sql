-- ROLLBACK for supabase/migrations/20261203120000_golf_event_attendance_player_guard.sql
--
-- Forward change (held; not applied anywhere when this file was written): one
-- trigger and function, helm_private.golf_event_attendance_player_guard(), and
-- golf_event_attendance_update_coach_or_player re-created with a WITH CHECK.
--
-- Prior state (the policy as supabase/schemas/policies/golf.sql carried it, no
-- WITH CHECK; no such trigger). WHAT THIS ROLLBACK COSTS: a player can again
-- write attendance marks and a late reply straight through the API (audit F1).
-- Nothing is lost; no row is changed by the forward file or by this one.

set local lock_timeout = '3s';

drop trigger if exists golf_event_attendance_player_guard
on public.golf_event_attendance;

drop function if exists helm_private.golf_event_attendance_player_guard();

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
);

-- VERIFY: select count(*) = 0 from pg_trigger
-- VERIFY: where tgname = 'golf_event_attendance_player_guard';
