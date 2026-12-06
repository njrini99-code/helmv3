import { formatWith } from '../lib/dates';

/**
 * Practice's clock words, in the team's zone. One place for them, so Home, the week and New plan say a time the same way:
 * "3:00 PM", and a range "3:00 to 5:00 PM", with the start's AM or PM said only when it differs from the end's:
 * "11:00 AM to 1:00 PM", "11:00 PM to 1:00 AM" (audit 1 Dec 2026: a range across noon or midnight dropped it).
 */
export const clockAt = (d: Date, zone: string): string => formatWith(d, { hour: 'numeric', minute: '2-digit', timeZone: zone });

const MERIDIEM = /\s?([AP]M)$/;

/** The clock without its AM or PM ("2:00"): a schedule's rows, whose card already says the range. */
export const clockBare = (d: Date, zone: string): string => clockAt(d, zone).replace(MERIDIEM, '');

/** "3:00 to 5:00 PM", "11:00 AM to 1:00 PM"; with no end, the start alone. */
export function clockRange(start: Date, end: Date | null, zone: string): string {
  const from = clockAt(start, zone);
  if (!end) return from;
  const to = clockAt(end, zone);
  const a = MERIDIEM.exec(from)?.[1];
  const b = MERIDIEM.exec(to)?.[1];
  return `${a && a === b ? from.replace(MERIDIEM, '') : from} to ${to}`;
}
