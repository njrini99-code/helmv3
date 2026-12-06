import type { PlanArea, PlanBlock } from '@/lib/coachhelm/v3/practice-plan/model';
import { DEFAULT_HOURS_SETTINGS } from '../screens/calendar/hours/rules';
import { addDays, insightWindow, toInsightPractice, type ChInsightPractice, type ChInsightsData, type ChInsightsSg, type ChSgRead } from '../data/practice-insights-shape';

/**
 * Practice insights for the preview (`coachhelm-practice-insights`): six weeks of a college team's published practices, built
 * through the page's own sums (`toInsightPractice`), and strokes gained in each of the states the page draws. Nothing is read.
 */

const ZONE = 'America/New_York';
const TODAY = '2026-11-26';
/** 4 PM on Thursday 26 Nov in New York: today's 3 PM practice has started, Friday's has not. */
const NOW = Date.parse('2026-11-26T21:00:00Z');

const IDS = ['p-ada', 'p-ben', 'p-cal', 'p-dev', 'p-eli', 'p-fin'];

let n = 0;
const id = () => `b${++n}`;
const base = { coach: null, note: '' };
const team = (title: string, len: number, area: PlanArea | null): PlanBlock => ({ id: id(), kind: 'team', title, len, place: '', drill: area ? { src: 'team', id: area } : null, ...base });
const stations = (title: string, areas: Array<PlanArea | null>): PlanBlock => ({
  id: id(),
  kind: 'stations',
  title,
  len: areas.length * 20 + (areas.length - 1) * 5,
  stations: areas.map((a, i) => ({ id: `s${i}`, place: '', coach: null, drill: a ? { src: 'team', id: a } : null, note: '' })),
  groupIds: [],
  turnMin: 20,
  moveMin: 5,
  turns: areas.length,
  grid: null,
  ...base,
});
const own = (len: number): PlanBlock => ({ id: id(), kind: 'own', title: 'Own work', len, place: '', lines: {}, ...base });
const brk = (len: number): PlanBlock => ({ id: id(), kind: 'break', title: 'Break', len, place: '', ...base });
const course = (len: number): PlanBlock => ({ id: id(), kind: 'course', title: 'Nine holes', len, holeFrom: 1, holeTo: 9, format: 'stroke', pairings: [], qualifierId: null, ...base });

/** The week's shape: Monday short game, Tuesday stations, Wednesday on the course, Thursday putting and own work. */
const WEEK: Array<{ dow: number; title: string; at: string; blocks: () => PlanBlock[] }> = [
  { dow: 0, title: 'Monday short game', at: '20:00', blocks: () => [team('Warm-up', 15, null), team('Up and down ladder', 45, 'short_game'), team('Bunker splash', 30, 'bunker'), brk(10), own(30)] },
  { dow: 1, title: 'Tuesday stations', at: '20:00', blocks: () => [team('Warm-up', 15, null), stations('Rotation', ['putting', 'approach', 'short_game']), team('Pressure putts', 20, 'putting')] },
  { dow: 2, title: 'Wednesday nine', at: '19:30', blocks: () => [team('Range', 30, 'tee'), course(150)] },
  { dow: 3, title: 'Thursday putting', at: '20:00', blocks: () => [team('Gate drill', 30, 'putting'), team('Lag ladder', 30, 'putting'), team('Wedge distances', 30, 'approach'), own(45)] },
];

function weekOf(monday: string, skip: number[] = []): ChInsightPractice[] {
  return WEEK.filter((w) => !skip.includes(w.dow)).map((w) => {
    const day = addDays(monday, w.dow);
    return toInsightPractice({
      planId: `plan-${day}`,
      title: w.title,
      blocks: w.blocks(),
      players: IDS,
      event: { start: `${day}T${w.at}:00Z`, allDay: false },
      zone: ZONE,
      now: NOW,
      areaOf: (r) => r.id as PlanArea,
    });
  });
}

const sixWeeks = insightWindow(TODAY, 6);
const PRACTICES: ChInsightPractice[] = [0, 1, 2, 3, 4, 5].flatMap((k) => weekOf(addDays(sixWeeks.from, 7 * k), k === 2 ? [2] : []));
// A Friday practice later this week, still planned: Hours draws it as Planned; Insights leaves it out.
PRACTICES.push(toInsightPractice({ planId: 'plan-fri', title: 'Friday qualifier prep', blocks: [team('Range', 30, 'tee'), team('Mystery drill', 30, null)], players: IDS, event: { start: '2026-11-27T19:00:00Z', allDay: false }, zone: ZONE, now: NOW, areaOf: (r) => r.id as PlanArea }));

const sg = (level: Partial<Record<string, number>>, change: Partial<Record<string, number>>, rounds = 18, players = 6): ChSgRead => ({
  status: 'ready',
  level: { total: level.total ?? null, tee: level.tee ?? null, approach: level.approach ?? null, around: level.around ?? null, putting: level.putting ?? null },
  change: { total: change.total ?? null, tee: change.tee ?? null, approach: change.approach ?? null, around: change.around ?? null, putting: change.putting ?? null },
  se: { total: 0.4, tee: 0.15, approach: 0.25, around: 0.15, putting: 0.12 },
  rounds,
  players,
});
const SG: Record<2 | 4 | 6, ChInsightsSg> = {
  2: { team: { status: 'thin', rounds: 4 } },
  4: { team: sg({ total: -1.2, tee: 0.1, approach: -0.9, around: -0.2, putting: -0.2 }, { total: 0.6, tee: -0.1, approach: 0.2, around: 0.1, putting: 0.4 }) },
  6: { team: sg({ total: -1.5, tee: 0.2, approach: -1.1, around: -0.3, putting: -0.3 }, { total: 0.2, tee: 0.0, approach: -0.2, around: 0.1, putting: 0.3 }, 27) },
};

/** PRAC-3: a Division I team with its seasons set, so late November reads against the 8 hours outside the playing season. */
const LIMITS: ChInsightsData['limits'] = {
  settings: { ...DEFAULT_HOURS_SETTINGS, fall: { from: '2026-09-01', to: '2026-11-08' }, spring: { from: '2027-01-15', to: '2027-05-31' } },
  from: 'saved',
  failed: false,
};
export const PI_DATA: ChInsightsData = { teamName: 'Demo University Golf', zone: ZONE, today: TODAY, practices: PRACTICES, sg: SG, limits: LIMITS };
export const PI_EMPTY: ChInsightsData = { ...PI_DATA, practices: [], sg: { 2: { team: { status: 'none' } }, 4: { team: { status: 'none' } }, 6: { team: { status: 'none' } } } };
export const PI_SG_FAILED: ChInsightsData = { ...PI_DATA, sg: { 2: { team: { status: 'failed' } }, 4: { team: { status: 'failed' } }, 6: { team: { status: 'failed' } } } };
