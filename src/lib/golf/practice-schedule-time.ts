import { zonedWallClock } from '@/lib/calendar/timezone';
import { wallClockInZone } from '@/lib/golf/timezone';

/**
 * Scheduled publish (RULES F6) clock rules, shared by the builder's Publish at, the server action and the plan bar. Every time here is
 * the team's zone (`golf_team_settings.timezone`), never the device's: a coach travelling with the team still means 8 PM at home.
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The instant `date` `time` reads on the wall in `zone`, or null for a malformed day or time. Daylight saving follows the zone. */
export function publishAtInstant(date: string, time: string, zone: string): Date | null {
  if (!DAY.test(date) || !TIME.test(time)) return null;
  const at = wallClockInZone(new Date(`${date}T00:00:00`), time, zone);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** The calendar day before `date` (`yyyy-MM-dd`), by the calendar, not by 24 hours. */
function dayBefore(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! - 1));
  return t.toISOString().slice(0, 10);
}

/** The two days the coach picks between: the night before the practice, and the practice's own day. */
export function publishDays(eventStart: string, zone: string): { nightBefore: string; practiceDay: string } | null {
  const wall = zonedWallClock(eventStart, zone);
  if (!wall) return null;
  return { nightBefore: dayBefore(wall.date), practiceDay: wall.date };
}

/** What the picker opens on: an existing schedule as it reads in the zone, else 8:00 PM the night before. */
export function defaultPublishAt(eventStart: string, zone: string, current: string | null): { date: string; time: string } | null {
  if (current) return zonedWallClock(current, zone);
  const days = publishDays(eventStart, zone);
  return days ? { date: days.nightBefore, time: '20:00' } : null;
}

/** "Tue 8:00 PM": the plan bar's line and the toast's. */
export function publishAtLine(iso: string, zone: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: zone }).format(new Date(iso)).replace(',', '');
}
