import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';
import { hoursTables, isHoursStoreMissing, settingsFromRow, type HoursSettingsRow } from '@/lib/golf/practice-hours';
import { chLogServer } from '../lib/track-server';
import { DEFAULT_HOURS_SETTINGS, divisionFromText, type ChHoursDivision, type ChHoursSettings } from '../screens/calendar/hours/rules';

/** Where a team's hour limits came from: its saved settings, the division on Settings, Team, or the default (Division I). */
export type ChHoursSettingsFrom = 'saved' | 'division' | 'default';

async function readDivision(sb: SupabaseClient<Database>, teamId: string): Promise<ChHoursDivision | null> {
  const team = await sb.from('golf_teams').select('organization_id').eq('id', teamId).maybeSingle();
  // A failed read drafts the week on the default division (Division I), so it is reported: the limits may be the wrong ones.
  if (team.error) chLogServer('hours', 'division', team.error, 'calendar');
  const orgId = team.data?.organization_id;
  if (team.error || !orgId) return null;
  const org = await sb.from('organizations').select('division').eq('id', orgId).maybeSingle();
  if (org.error) chLogServer('hours', 'division', org.error, 'calendar');
  if (org.error || !org.data) return null;
  return divisionFromText((org.data as { division: string | null }).division);
}

/** The team's limits as Practice hours reads them, and where they came from. */
export interface ChHoursSettingsRead {
  settings: ChHoursSettings;
  untimedHours: number | null;
  settingsFrom: ChHoursSettingsFrom;
  storeMissing: boolean;
  settingsError: boolean;
}

/**
 * The team's saved limits, else the division on Settings, Team, else the default (Division I, in season): the one read Practice
 * hours and Practice's Insights share (PRAC-3, owner 3 Dec 2026), so both read a week against the same limit.
 */
export async function loadHoursSettings(sb: SupabaseClient<Database>, teamId: string): Promise<ChHoursSettingsRead> {
  const [settingsRes, division] = await Promise.all([
    hoursTables(sb).from('golf_team_hours_settings').select('*').eq('team_id', teamId).maybeSingle(),
    readDivision(sb, teamId).catch((err: unknown) => {
      chLogServer('hours', 'division', err, 'calendar');
      return null;
    }),
  ]);
  let storeMissing = false;
  let settingsError = false;
  let settings: ChHoursSettings = { ...DEFAULT_HOURS_SETTINGS, ...(division ? { division } : {}) };
  let untimedHours: number | null = null;
  let settingsFrom: ChHoursSettingsFrom = division ? 'division' : 'default';
  if (settingsRes.error) {
    if (isHoursStoreMissing(settingsRes.error.code)) storeMissing = true;
    else {
      settingsError = true;
      chLogServer('hours', 'settings', settingsRes.error, 'calendar');
    }
  } else if (settingsRes.data) {
    ({ settings, untimedHours } = settingsFromRow(settingsRes.data as HoursSettingsRow));
    settingsFrom = 'saved';
  }
  return { settings, untimedHours, settingsFrom, storeMissing, settingsError };
}

