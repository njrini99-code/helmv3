/**
 * CAL-3, copy a week (server side): which of a week's events may be copied to the next week, where each copy lands, and
 * the key that makes each copy safe to repeat. Pure, so the action (`copyGolfEventsToNextWeek` in
 * `src/app/golf/actions/calendar-events.ts`) and its tests share it. Server-only: it uses `node:crypto`.
 */
import { createHash } from 'node:crypto';
import { isClassEvent } from '@/lib/calendar/class-events';
import { getValidTimezone, zonedWallClock } from '@/lib/calendar/timezone';

/** The most events one copy sends; a week with more is copied in two passes. */
export const COPY_WEEK_MAX = 60;

/** Plain team events only: rounds belong to Tournaments (P-5), trips to Travel, classes to the roster's timetable. */
export const COPYABLE_EVENT_TYPES: ReadonlySet<string> = new Set(['practice', 'meeting', 'other']);

export type CopySkip = 'not-found' | 'not-copyable' | 'cancelled' | 'series' | 'outside-week';

export interface CopySourceRow {
  event_type: string;
  status: string | null;
  recurrence_rule: string | null;
  parent_event_id: string | null;
  description: string | null;
  start_time: string;
  all_day: boolean | null;
}

const DAY_MS = 86_400_000;

/** `yyyy-MM-dd` plus `n` days. */
export function addDayString(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** The team-zone day a stored start falls on: an all-day row's UTC date as written, a timed row's day in the zone. */
export function sourceDay(row: Pick<CopySourceRow, 'start_time' | 'all_day'>, timeZone: string): string | null {
  if (row.all_day) return row.start_time.slice(0, 10);
  return zonedWallClock(row.start_time, timeZone)?.date ?? null;
}

/** Why a source row isn't copied, or null when it is. `fromWeek` is the source week's first day (team zone). */
export function copySkipReason(row: CopySourceRow, fromWeek: string, timeZone: string): CopySkip | null {
  if (!COPYABLE_EVENT_TYPES.has(row.event_type) || isClassEvent(row)) return 'not-copyable';
  if (row.status === 'cancelled') return 'cancelled';
  // A series already repeats; copying one of its days would double it.
  if (row.recurrence_rule || row.parent_event_id) return 'series';
  const day = sourceDay(row, timeZone);
  if (!day || day < fromWeek || day > addDayString(fromWeek, 6)) return 'outside-week';
  return null;
}

/** `Date#getTimezoneOffset`'s sign (minutes, positive west of UTC) for `timeZone` at the instant `at`. */
export function zoneOffsetAt(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: getValidTimezone(timeZone),
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return Math.round((at - wall) / 60_000);
}

/** The instant a wall-clock `date` `time` in `timeZone` names, with that day's own offset (a DST week keeps its times). */
export function zonedWallToMs(date: string, time: string, timeZone: string): number {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const first = guess + zoneOffsetAt(guess, timeZone) * 60_000;
  return guess + zoneOffsetAt(first, timeZone) * 60_000;
}

/** A timed instant moved `days` calendar days on the team's wall clock; null when it can't be read. */
export function shiftZoned(iso: string, days: number, timeZone: string): { date: string; time: string; offset: number; iso: string } | null {
  const w = zonedWallClock(iso, timeZone);
  if (!w) return null;
  const date = addDayString(w.date, days);
  const ms = zonedWallToMs(date, w.time, timeZone);
  return { date, time: w.time, offset: zoneOffsetAt(ms, timeZone), iso: new Date(ms).toISOString() };
}

/**
 * The key a copy is published under: the same team, source event and target day always give the same id, so a Retry,
 * a second press or the sheet opened twice lands on the copy already made (createGolfEvent's request-id readback)
 * instead of adding it again. UUID v5 layout over SHA-1, in a namespace of its own.
 */
export function copyKey(teamId: string, sourceId: string, targetDay: string): string {
  const hex = createHash('sha1').update(`helm:calendar:copy-week:v1:${teamId}:${sourceId}:${targetDay}`).digest('hex');
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}
