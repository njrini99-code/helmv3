import type { ChHoursWeek, ChInsightsLimits } from '../../data/practice-insights-shape';
import { addDays, dayWords, hoursWords } from '../../data/practice-insights-shape';
import { pluralWord } from '../../lib/plural';
import { fmtHours, HOURS_DIVISIONS, limitsFor, weekdayName, type ChHoursLimits, type ChHoursSegment } from '../calendar/hours/rules';

/**
 * PRAC-3 (owner pick A, 3 Dec 2026): a week of planned hours read against the team's own limit, the one Calendar's Practice hours
 * reads (`limitsFor`, `screens/calendar/hours/rules.ts`), on the week's Monday, so the part of the season is the week's own.
 * Practice never states a limit of its own. Over is amber (a loss), never red, and a week with no weekly limit is never over.
 * Pure: the Hours tab and its tests share it.
 */

export interface ChWeekLimit {
  limits: ChHoursLimits;
  /** The weekly limit in minutes; null when there is none. */
  capMin: number | null;
  /** Minutes over it; null when under it or there is none. */
  overMin: number | null;
  /** Beside the week's total: "of 8 h", or "No weekly limit". */
  figure: string;
  /** "3 h 10 over the week, with Saturday still planned"; null when not over. */
  warn: string | null;
  /** The rule in one line: "NCAA Division I, outside the playing season: 8 hours a week and two days off (17.1.7.2, 17.1.7.5)." */
  rule: string;
  /** The days with no practice: "Days off so far: 3.", "Days off: 2."; null for a week not begun. */
  daysOff: string | null;
  /** A finished week had fewer days off than the rule asks. */
  shortOfDaysOff: boolean;
}

const SEGMENT_WORDS: Record<ChHoursSegment, string> = {
  championship: 'in the playing season',
  nonchampionship: 'in the fall season',
  outside: 'outside the playing season',
};
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const daysOffWords = (n: number) => `${COUNT[n] ?? n} ${pluralWord(n, 'day')} off`;
const divisionLabel = (l: ChHoursLimits) => HOURS_DIVISIONS.find((d) => d.value === l.division)?.label ?? 'Your limits';

function listWords(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The rule a week is read against, in one line with its bylaws. */
export function ruleLine(l: ChHoursLimits): string {
  const parts: string[] = [];
  if (l.day != null) parts.push(`${fmtHours(l.day)} ${pluralWord(l.day, 'hour')} a day`);
  if (l.week != null) parts.push(`${fmtHours(l.week)} ${pluralWord(l.week, 'hour')} a week`);
  if (l.daysOff > 0) parts.push(daysOffWords(l.daysOff));
  const what = parts.length ? listWords(parts) : 'no hour limits';
  const bylaws = [...new Set([l.bylaws.day, l.bylaws.week, l.bylaws.dayOff].filter((b): b is string => !!b))];
  const who = l.division === 'custom' ? 'Your limits' : `${divisionLabel(l)}, ${SEGMENT_WORDS[l.segment]}`;
  return `${who}: ${what}${bylaws.length ? ` (${bylaws.join(', ')})` : ''}.`;
}

/** One week against its limit. `today` is the team's date, so "so far" and "still planned" are the team's. */
export function weekLimit(read: ChInsightsLimits, week: ChHoursWeek, today: string): ChWeekLimit {
  const limits = limitsFor(read.settings, week.monday);
  const capMin = limits.week != null ? Math.round(limits.week * 60) : null;
  const overMin = capMin != null && week.minutes > capMin ? week.minutes - capMin : null;
  const planned = [...new Set(week.rows.filter((p) => p.upcoming).map((p) => p.day))].map((d) => dayWords(d, { weekday: 'long' }));
  const warn = overMin != null ? `${hoursWords(overMin)} over the week${planned.length ? `, with ${listWords(planned)} still planned` : ''}` : null;

  let daysOff: string | null = null;
  let shortOfDaysOff = false;
  if (week.monday <= today) {
    const last = week.sunday < today ? week.sunday : today;
    const busy = new Set(week.rows.map((p) => p.day));
    let off = 0;
    for (let d = week.monday; d <= last; d = addDays(d, 1)) if (!busy.has(d)) off += 1;
    const done = week.sunday < today;
    daysOff = done ? `Days off: ${off}.` : `Days off so far: ${off}.`;
    shortOfDaysOff = done && off < limits.daysOff;
  }
  return { limits, capMin, overMin, figure: capMin != null ? `of ${hoursWords(capMin)}` : 'No weekly limit', warn, rule: ruleLine(limits), daysOff, shortOfDaysOff };
}

/**
 * What the Hours tab says about where the limits came from, when it is not the team's own saved or division setting: the defaults
 * stand in (no division set, or the saved limits didn't load), or no season dates are set so every week reads as in season.
 * Null when there is nothing assumed.
 */
export function limitsAssumed(read: ChInsightsLimits, weeks: readonly ChHoursWeek[]): string | null {
  const seasonAssumed = weeks.some((w) => limitsFor(read.settings, w.monday).segmentAssumed);
  const said: string[] = [];
  if (read.failed) said.push('Your saved limits didn’t load, so these weeks are read against Calendar’s defaults.');
  else if (read.from === 'default') said.push('No division is set, so these weeks are read against NCAA Division I.');
  if (seasonAssumed && read.settings.division !== 'custom') said.push('No season dates are set, so every week counts as in season.');
  return said.length ? said.join(' ') : null;
}

/** Calendar's Practice hours counts weeks from another day: said once, since these are Monday to Sunday. */
export function weekStartNote(read: ChInsightsLimits): string | null {
  const start = read.settings.weekStartsOn;
  return start === 1 ? null : `Calendar’s Practice hours counts weeks from ${weekdayName(start)}; these are Monday to Sunday.`;
}
