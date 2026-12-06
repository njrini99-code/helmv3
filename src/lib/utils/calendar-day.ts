/**
 * A calendar day ('YYYY-MM-DD') as words, the same day in every zone. Read at midnight UTC by the native parser it prints
 * the day before in any zone west of UTC, so it is read at noon UTC and formatted in UTC. Anything else is passed through.
 * One place for the qualifier-created notice and the CoachHelm card that previews it (qualifiers audit 2026-12-02, P2 8).
 */
export function formatCalendarDay(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}
