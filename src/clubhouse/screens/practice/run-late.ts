import { stationsLen, type PlanBlock, type PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { MAX_MIN } from './builder/builder-model';

/**
 * Running late (PRAC-2, owner pick A, 3 Dec 2026): the pure half of Run's one sheet. During practice it moves the rest of
 * practice by growing or shrinking the block under way; before practice it moves the start (the calendar event's time), so
 * Warm-up keeps its length. The sheet shows each block's new time beside the old before anything is saved, and its key says
 * what really moves, which is not always the step chosen: a rotation moves a whole number of minutes a turn, and a block
 * never goes under 5 minutes.
 */

/** The steps the sheet offers: earlier by 5, later by 5, 10 or 15. */
export const LATE_STEPS = [-5, 5, 10, 15] as const;
export type LateStep = (typeof LATE_STEPS)[number];

const MIN_BLOCK = 5;
const MAX_TURN = 60;

/**
 * The block under way, `by` minutes longer (or shorter). A Team, Course, Own work or Break block changes its own length. A
 * Stations block keeps its stations in step: each turn changes by `by` shared across the turns, at least a minute, so a rotation
 * of three turns asked for 10 more minutes gives 3 a turn, 9 in all. Lengths stay inside the builder's bounds.
 */
export function lateBlock(b: PlanBlock, by: number): PlanBlock {
  if (b.kind === 'stations') {
    const per = Math.round(by / Math.max(1, b.turns)) || Math.sign(by);
    const turnMin = Math.min(MAX_TURN, Math.max(MIN_BLOCK, b.turnMin + per));
    const next = { ...b, turnMin };
    return { ...next, len: stationsLen(next) };
  }
  return { ...b, len: Math.min(MAX_MIN, Math.max(MIN_BLOCK, b.len + by)) };
}

/** The plan with the block at `index` moved by `by` (the shift Run saves and republishes). */
export function lateBody(body: PlanBodyV2, index: number, by: number): PlanBodyV2 {
  const blocks = body.variants.main.blocks.map((b, i) => (i === index ? lateBlock(b, by) : b));
  return { ...body, variants: { ...body.variants, main: { blocks } } };
}

const total = (body: PlanBodyV2) => body.variants.main.blocks.reduce((n, b) => n + b.len, 0);

export interface LateRow {
  id: string;
  title: string;
  /** When it starts now, and when it started before the move (equal for the block under way, whose end moves). */
  at: Date;
  was: Date;
  /** The block under way: its end moves, so the row says its new end instead of a new start. */
  current?: { end: Date; wasEnd: Date };
}

export interface LatePreview {
  /** What really moves, in minutes: the new end less the old (0 when a clamp leaves nothing to move). */
  moved: number;
  end: Date;
  wasEnd: Date;
  rows: LateRow[];
  /** Minutes past the practice's calendar end (R10: a warning, never a block); null when it fits or the practice has no end. */
  over: number | null;
}

/** During practice: the block under way and every block after it, with their new times beside the old. */
export function latePreview(body: PlanBodyV2, start: Date, index: number, by: number, eventEnd: Date | null): LatePreview {
  const next = lateBody(body, index, by);
  const s = start.getTime();
  const before = body.variants.main.blocks;
  const after = next.variants.main.blocks;
  let was = s;
  let at = s;
  const rows: LateRow[] = [];
  for (let i = 0; i < before.length; i++) {
    const b = before[i]!;
    const n = after[i]!;
    if (i === index) rows.push({ id: b.id, title: b.title, at: new Date(at), was: new Date(was), current: { end: new Date(at + n.len * 60_000), wasEnd: new Date(was + b.len * 60_000) } });
    else if (i > index) rows.push({ id: b.id, title: b.title, at: new Date(at), was: new Date(was) });
    was += b.len * 60_000;
    at += n.len * 60_000;
  }
  const end = new Date(s + total(next) * 60_000);
  const moved = Math.round((end.getTime() - (s + total(body) * 60_000)) / 60_000);
  return { moved, end, wasEnd: new Date(s + total(body) * 60_000), rows, over: overBy(end, eventEnd) };
}

/** Before practice: every block moves with the start, by exactly `by`, and the calendar's end moves with it. */
export function startPreview(body: PlanBodyV2, start: Date, by: number): LatePreview {
  const shift = by * 60_000;
  let at = start.getTime();
  const rows = body.variants.main.blocks.map((b) => {
    const row = { id: b.id, title: b.title, at: new Date(at + shift), was: new Date(at) };
    at += b.len * 60_000;
    return row;
  });
  return { moved: by, end: new Date(at + shift), wasEnd: new Date(at), rows, over: null };
}

/** How far past the practice's end the plan now runs, in whole minutes; null when it fits. */
export function overBy(end: Date, eventEnd: Date | null): number | null {
  if (!eventEnd) return null;
  const past = Math.ceil((end.getTime() - eventEnd.getTime()) / 60_000);
  return past > 0 ? past : null;
}

/** The steps a start move may take: none that puts the start at or before now. */
export function startSteps(start: Date, now: number): LateStep[] {
  return LATE_STEPS.filter((by) => start.getTime() + by * 60_000 > now);
}

/** The key's words: what it does, in the minutes that really move. */
export function lateKey(mode: 'rest' | 'start', moved: number, newStart?: string): string {
  if (mode === 'start') return newStart ? `Start at ${newStart}` : 'Move the start';
  if (moved === 0) return 'Nothing to move';
  return moved > 0 ? `Move the rest ${moved} min later` : `Move the rest ${-moved} min earlier`;
}

/** The step's label on the segment: a true minus for earlier. */
export const stepLabel = (by: number): string => (by < 0 ? `−${-by}` : `+${by}`);
