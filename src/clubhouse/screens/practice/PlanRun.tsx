'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { publishPracticePlan } from '@/app/golf/actions/practice-publish';
import { savePracticePlan } from '@/app/golf/actions/practice-plans';
import { pathFor, type PlanBlock, type PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { drillKey, type DrillSnapshot } from '@/lib/coachhelm/v3/practice-plan/lifecycle';
import { useChangedValue } from '../../lib/changed-value';
import { formatWith } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { CH_DUR_MS, CH_EASE_OUT } from '../../lib/motion';
import { chMotionModeNow, useChReducedMotion } from '../../lib/reduced-motion';
import { plural } from '../../lib/plural';
import { Button } from '../../ui/Button';
import { ListPresence, PresenceRow } from '../../ui/ListPresence';
import { Modal } from '../../ui/Modal';
import { Swap } from '../../ui/Swap';
import { Switch } from '../../ui/Switch';
import { useToast } from '../../ui/Toast';
import { chReport } from '../../lib/track';
import { fmtMinutes, stepLength } from './builder/builder-model';
import type { ChPlanScores } from '../../data/practice-scores';
import { RunScores } from './ScoreEntry';

const QUARTER = 15 * 60_000;

/** From 15 minutes before the start until the end. Shift itself is offered only once practice is live (see `shiftOffered`). */
export function runWindowOpen(now: number, start: Date, totalMin: number): boolean {
  return now >= start.getTime() - QUARTER && now <= start.getTime() + totalMin * 60_000;
}

/** Which block is under way, or the first one before it starts. */
export function currentBlockIndex(body: PlanBodyV2, start: Date, now: number): number {
  let at = start.getTime();
  const blocks = body.variants.main.blocks;
  for (let i = 0; i < blocks.length; i++) {
    at += blocks[i]!.len * 60_000;
    if (now < at) return i;
  }
  return Math.max(0, blocks.length - 1);
}

/**
 * Whether Run offers Shift: only while practice is live. Before the start the block "under way" is the first one, so a shift
 * stretched or cut Warm-up instead of moving the start (tab scout 2026-12-03). Moving the start is the calendar event's time,
 * which Run does not write.
 */
export function shiftOffered(phase: RunPhase, now: number, start: Date, totalMin: number): boolean {
  return phase === 'live' && runWindowOpen(now, start, totalMin);
}

/** The shift itself: the block under way grows or shrinks by 5, which moves everything after it. */
export function shiftBody(body: PlanBodyV2, index: number, by: -5 | 5): PlanBodyV2 {
  const blocks = body.variants.main.blocks.map((b, i) => (i === index ? stepLength(b, by) : b));
  return { ...body, variants: { ...body.variants, main: { blocks } } };
}

/** Where a block is, in a word or two: its place, its stations, or its holes. */
function blockWhere(b: PlanBodyV2['variants']['main']['blocks'][number]): string {
  if (b.kind === 'stations') return plural(b.stations.length, 'station');
  if (b.kind === 'course') return `Holes ${b.holeFrom} to ${b.holeTo}`;
  return b.place;
}

/**
 * Where everyone is, block by block, when nobody can be followed by group: no groups with players, or no players at all. A Stations
 * block is its stations as one stop. Without this a plan with no players showed "Done" from the first minute (audit 1 Dec 2026, P2).
 */
export function teamStops(body: PlanBodyV2, start: Date): Array<{ place: string; start: Date; end: Date }> {
  let at = start.getTime();
  return body.variants.main.blocks.map((b) => {
    const s = at;
    at += b.len * 60_000;
    return { place: b.kind === 'team' || b.kind === 'break' || b.kind === 'own' ? b.place || b.title : blockWhere(b), start: new Date(s), end: new Date(at) };
  });
}

/** The rows Run draws: one per group with players, or the whole team as one row when nobody is grouped. */
export function runRows(body: PlanBodyV2, start: Date, now: number): Array<{ id: string; letter: string | null; name: string; now: { place: string; start: Date; end: Date } | null; next: { place: string; start: Date; end: Date } | null }> {
  const groups = body.groups.filter((g) => g.players.length > 0);
  if (!groups.length) {
    const stops = teamStops(body, start);
    const at = stops.findIndex((s) => now < s.end.getTime());
    return [{ id: 'all', letter: null, name: 'Everyone', now: at >= 0 ? stops[at]! : null, next: at >= 0 ? (stops[at + 1] ?? null) : null }];
  }
  return groups.map((g) => {
    const stops = pathFor(body, g.players[0]!, start);
    const at = stops.findIndex((s) => now < s.end.getTime());
    return { id: g.id, letter: 'ABCDEF'[body.groups.indexOf(g)] ?? null, name: g.name, now: at >= 0 ? stops[at]! : null, next: at >= 0 ? (stops[at + 1] ?? null) : null };
  });
}

/** What is left after the block under way: each block's start, name, where it is and how long. */
export function restOfPractice(body: PlanBodyV2, start: Date, index: number, clock: (d: Date) => string): Array<{ id: string; time: string; title: string; line: string }> {
  const blocks = body.variants.main.blocks;
  let at = start.getTime() + blocks.slice(0, index + 1).reduce((n, b) => n + b.len, 0) * 60_000;
  return blocks.slice(index + 1).map((b) => {
    // A block named for where it is ("Holes 1 to 6") says so once.
    const where = blockWhere(b);
    const row = { id: b.id, time: clock(new Date(at)), title: b.title, line: [where === b.title ? '' : where, `${b.len} min`].filter(Boolean).join(' · ') };
    at += b.len * 60_000;
    return row;
  });
}

/**
 * MO-8: the next moment Run changes on its own: the start, the end of a block, or a group's next stop, whichever comes
 * first after `now` (null once practice is over). Run sets a timer for it, so a block hands over on time rather than at
 * the next 30-second tick.
 */
export function nextBoundary(body: PlanBodyV2, start: Date, now: number): number | null {
  let at = start.getTime();
  const marks = [at];
  for (const b of body.variants.main.blocks) marks.push((at += b.len * 60_000));
  for (const r of runRows(body, start, now)) {
    if (r.now) marks.push(r.now.end.getTime());
    if (r.next) marks.push(r.next.start.getTime());
  }
  const ahead = marks.filter((t) => t > now);
  return ahead.length ? Math.min(...ahead) : null;
}

/** How long before the start Run shows "Starts in", and how long after the end it says practice is over. */
const LEAD = 2 * 60 * 60_000;

/**
 * Where Run is against the clock: `before` (up to 2 hours ahead: "Starts in 25 min"), `live` (from the start to the end), `after`
 * (up to 2 hours past the end: "Practice is over"), and `none` outside those, when Run draws nothing. Epochs only: the team's zone
 * names the times, never decides the phase, so a practice that runs past midnight stays one practice.
 */
export type RunPhase = 'none' | 'before' | 'live' | 'after';
export function runPhase(now: number, start: Date, totalMin: number): RunPhase {
  const s = start.getTime();
  const e = s + totalMin * 60_000;
  if (now < s - LEAD || now >= e + LEAD) return 'none';
  if (now < s) return 'before';
  return now < e ? 'live' : 'after';
}

/** "25 min", "1 h 10": how long, said the way Practice says every length. */
export const runLength = (min: number): string => fmtMinutes(Math.max(1, Math.round(min)));

/** The frozen drill a Team block names (RULES R12): Run reads what players were sent, not the bank as it is today. */
function frozenDrillName(b: PlanBlock | undefined, drills: DrillSnapshot | null | undefined): string | null {
  if (!b || b.kind !== 'team' || !b.drill || !drills) return null;
  return drills[drillKey(b.drill)]?.name ?? null;
}

/**
 * W11: a finished practice's line when it had scored drills: "Done · 6 of 8 scored", every scored drill once per player, so a
 * coach sees at a glance what was left unscored. Null without scoring (the line says when it ended instead).
 */
export function doneWords(scores: ChPlanScores | null, players: number): string | null {
  if (!scores || !scores.drills.length || !players) return null;
  const want = scores.drills.length * players;
  const drills = new Set(scores.drills.map((d) => `${d.blockId}|${d.drillId}`));
  const got = new Set(scores.results.filter((r) => drills.has(`${r.blockId}|${r.drillId}`)).map((r) => `${r.blockId}|${r.drillId}|${r.playerId}`)).size;
  return `Done · ${Math.min(got, want)} of ${want} scored`;
}

/**
 * Run (N-00 4.12), a coach's on the day. Before the start it counts down and shows where everyone begins; during practice it says
 * what is on now in type readable at arm's length, the time left in it, where each group is now and next, two buttons that move
 * the rest of practice, and the rest of the day; after the end it says practice is over. A move saves and republishes in one step;
 * telling players is off by default, because players watching the page see it update.
 *
 * `body` is the live version, what players have (R13): Run never shows a coach's unpublished edit as Up next. `edited`: the draft
 * holds edits players don't have. A shift saves a body and publishes it, and the save would replace those edits (or publish them),
 * so Shift is off until the coach publishes or discards them (audit 1 Dec 2026, P1). Every clock is the team's zone.
 */
export function PlanRun({ planId, title, version, body, draft, start, zone, serverNow, edited = false, drills = null, scores = null }: { planId: string; title: string; version: number; body: PlanBodyV2; draft?: PlanBodyV2; start: Date; zone: string; serverNow: number; edited?: boolean; drills?: DrillSnapshot | null; /** Practice F5: the plan's scored drills, for the block under way. */ scores?: ChPlanScores | null }) {
  const router = useRouter();
  const toast = useToast();
  const [now, setNow] = useState(serverNow);
  // The shift asked for, with the block under way when its button was pressed: a confirm a minute later shifts that block.
  const [moving, setMoving] = useState<{ by: -5 | 5; index: number } | null>(null);
  const [tell, setTell] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    // A phone pocketed mid-practice comes back to the right block at once, not up to a minute later.
    const seen = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    const t = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);
  const total = body.variants.main.blocks.reduce((n, b) => n + b.len, 0);
  const phase = runPhase(now, start, total);
  // MO-8: the clock also ticks at the next boundary, so the handoff into the next block (and W11's done line) lands on
  // the minute it happens. A boundary hours away is left to the 30-second tick.
  const boundary = phase === 'none' ? null : nextBoundary(body, start, now);
  useEffect(() => {
    if (boundary == null) return undefined;
    const wait = boundary - Date.now() + 50;
    if (wait > LEAD) return undefined;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, wait));
    return () => clearTimeout(t);
  }, [boundary]);
  // W11 (motion audit 2026-12-03): a practice that finishes on this screen says so once. Its done line fades in over the quick
  // beat with one success haptic; a practice already over when the screen opened (or a revisit) shows it still.
  const { from: wasPhase, seq: phaseSeq } = useChangedValue<RunPhase>(phase);
  const finished = phase === 'after' && phaseSeq > 0 && wasPhase === 'live';
  const doneLine = useRef<HTMLParagraphElement>(null);
  const reduced = useChReducedMotion();
  const finishedAt = useRef(0);
  useLayoutEffect(() => {
    if (!finished || finishedAt.current === phaseSeq) return undefined;
    finishedAt.current = phaseSeq;
    haptic('success');
    const el = doneLine.current;
    if (!el || reduced || chMotionModeNow() !== 'full' || typeof el.animate !== 'function') return undefined;
    const run = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CH_DUR_MS.quick, easing: `cubic-bezier(${CH_EASE_OUT.join(', ')})` });
    return () => run.cancel();
  }, [finished, phaseSeq, reduced]);
  if (phase === 'none') return null;
  const clock = (d: Date) => formatWith(d, { hour: 'numeric', minute: '2-digit', timeZone: zone });
  const end = new Date(start.getTime() + total * 60_000);
  const endsAt = clock(end);
  if (phase === 'after') {
    const done = doneWords(scores, body.players.length);
    return (
      <section className="ch-prc-run" data-phase="after" aria-label="Run practice">
        <div className="ch-prc-run__card ch-prc-run__over">
          <h2 className="ch-prc-run__big">Practice is over</h2>
          <p ref={done ? undefined : doneLine} className="ch-num">
            Ended at {endsAt} · {runLength(total)}
          </p>
          {done && (
            <p ref={doneLine} className="ch-num">
              {done}
            </p>
          )}
        </div>
      </section>
    );
  }
  const rows = runRows(body, start, now);
  const blocks = body.variants.main.blocks;
  const index = currentBlockIndex(body, start, now);
  const startsAt = start.getTime() + blocks.slice(0, index).reduce((n, b) => n + b.len, 0) * 60_000;
  const block = blocks[index];
  const blockEnd = startsAt + (block?.len ?? 0) * 60_000;
  const nextEnd = Math.min(...rows.flatMap((r) => (r.now ? [r.now.end.getTime()] : [])));
  const inMin = Number.isFinite(nextEnd) ? Math.max(1, Math.ceil((nextEnd - now) / 60_000)) : null;
  const rotating = block?.kind === 'stations';
  const shiftable = shiftOffered(phase, now, start, total);
  const drill = frozenDrillName(block, drills);
  const nextBlock = blocks[index + 1];
  // The column's clock, as the sheet prints it: no AM or PM. The end of practice says the period once.
  const rest = restOfPractice(body, start, phase === 'before' ? -1 : index, (d) => clock(d).replace(/\s?[AP]M$/, ''));
  const until = Math.max(1, Math.ceil((start.getTime() - now) / 60_000));
  const left = block ? Math.max(0, Math.min(1, (blockEnd - now) / ((block.len || 1) * 60_000))) : 0;
  const move = async () => {
    if (!moving || edited) return;
    setBusy(true);
    // The stored draft is shifted, not the live copy: with no edits pending they are the same plan, and only the draft keeps Own work lines.
    const next = shiftBody(draft ?? body, moving.index, moving.by);
    const saved = await savePracticePlan({ planId, expectedVersion: version, title, step: 'blocks', body: next }).catch((err: unknown) => {
      chReport(err, { surface: 'practice.run', action: 'practice.moveBlocks', severity: 'high' });
      return { success: false as const, error: 'That didn’t move.' };
    });
    if (!saved.success) {
      setBusy(false);
      setMoving(null);
      return toast({ tone: 'error', title: saved.error ?? 'That didn’t move.' });
    }
    const published = await publishPracticePlan({ planId, expectedVersion: saved.version, notify: tell ? 'now' : 'none' }).catch((err: unknown) => {
      chReport(err, { surface: 'practice.run', action: 'practice.republish', severity: 'high' });
      return { success: false as const, error: 'Saved, but players still see the old times.' };
    });
    setBusy(false);
    setMoving(null);
    if (!published.success) return toast({ tone: 'error', title: published.error ?? 'Saved, but players still see the old times.' });
    router.refresh();
  };
  return (
    <section className="ch-prc-run" data-phase={phase} aria-label="Run practice">
      <div className="ch-prc-run__card">
        {phase === 'before' ? (
          <div className="ch-prc-run__now" data-ch="run-before">
            <div className="ch-prc-run__what">
              <h2 className="ch-prc-run__big ch-num">Starts in {runLength(until)}</h2>
              <p className="ch-num">
                {clock(start)} · First, {block?.title}
                {block && 'place' in block && block.place ? ` at ${block.place}` : ''}
              </p>
            </div>
          </div>
        ) : (
          <div className="ch-prc-run__now" data-ch="run-live">
            <div className="ch-prc-run__what">
              <h2 className="ch-sr-only">Now</h2>
              {/* MO-8 (motion 3 Dec 2026, CH-13640): when a block ends the next one rises into Now (ui/Swap, settle, keyed on the
                  block): the old copy leaves over the quick beat and the new one rises 6 px over the base beat. A shift
                  keeps the block, so its new times change in place. No haptic. */}
              <Swap swapKey={block?.id ?? 'none'} className="ch-prc-run__swap">
                <b className="ch-prc-run__big">{block?.title}</b>
                <p className="ch-num">
                  {clock(new Date(startsAt))} to {clock(new Date(blockEnd))}
                  {drill ? ` · ${drill}` : ''}
                </p>
              </Swap>
            </div>
            {inMin !== null && (
              <p className="ch-prc-run__clock">
                {/* Said once to a screen reader: "Rotate in 12 min". The figure is drawn big for a glance from arm's length. */}
                <span className="ch-sr-only">
                  {rotating ? 'Rotate' : 'Next'} in {inMin} min
                </span>
                <b className="ch-num" aria-hidden="true">
                  {inMin}
                </b>
                <span aria-hidden="true">{rotating ? 'min to rotate' : 'min left'}</span>
              </p>
            )}
            <span className="ch-prc-run__bar" aria-hidden="true">
              {/* The time left in the block, by scaleX from the leading edge (motion audit 2026-12-03, F6), never a width. */}
              <i style={{ transform: `scaleX(${Math.round(left * 1000) / 1000})`, transformOrigin: 'left' }} />
            </span>
          </div>
        )}
        <ul className="ch-prc-run__groups">
          {rows.map((r) => (
            <li key={r.id}>
              {r.letter ? <i className={`ch-prc-disc g-${r.letter}`} role="img" aria-label={`Group ${r.letter}`}>{r.letter}</i> : <span />}
              <span>
                <b>{r.now?.place ?? 'Done'}</b>
                {r.now && <small className="ch-num">{phase === 'before' ? `First, from ${clock(r.now.start)}` : `Now, until ${clock(r.now.end)}`}</small>}
                {!r.now && <small>For today</small>}
              </span>
              <span>
                {r.next && (
                  <>
                    <b>{r.next.place}</b>
                    {/* The next stop starts as this one ends: the clock is said once, on Now. A gap between them is the only time Next has its own. */}
                    <small className="ch-num">{r.now && r.next.start.getTime() !== r.now.end.getTime() ? `Next, ${clock(r.next.start)}` : 'Next'}</small>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
        {phase === 'live' && nextBlock && (
          <Swap swapKey={nextBlock.id}>
            <p className="ch-prc-run__then ch-num">
              <span>Then {clock(new Date(blockEnd))}</span>
              <b>{nextBlock.title}</b>
              <span>{runLength(nextBlock.len)}</span>
            </p>
          </Swap>
        )}
        {phase === 'live' && scores && <RunScores planId={planId} blockId={blocks[index]?.id} drills={scores.drills} results={scores.results} players={body.players.flatMap((id) => (scores.names[id] ? [{ id, name: scores.names[id]! }] : []))} preview={planId === 'preview'} endsAt={end.getTime()} />}
        {shiftable && (
          <div className="ch-prc-run__a" role="group" aria-label="Shift the rest of practice">
            <span>Shift the rest</span>
            <Button data-ctl="CTL-P017-035" className="ch-num" disabled={edited} onClick={() => setMoving({ by: -5, index })} aria={{ label: 'Shift the rest 5 min earlier' }}>
              5 min earlier
            </Button>
            <Button data-ctl="CTL-P017-036" className="ch-num" disabled={edited} onClick={() => setMoving({ by: 5, index })} aria={{ label: 'Shift the rest 5 min later' }}>
              5 min later
            </Button>
          </div>
        )}
        {shiftable && edited && <p className="ch-prc-note" data-ch="run-shift-held">Publish or discard your edits to shift the rest of practice.</p>}
      </div>
      <div className="ch-prc-run__rest" role="group" aria-labelledby="ch-prc-run-rest">
        <header className="ch-prc-run__h">
          <h2 id="ch-prc-run-rest">{phase === 'before' ? 'Today' : 'Up next'}</h2>
          <span className="ch-num">Ends {endsAt}</span>
        </header>
        {rest.length > 0 ? (
          <ol className="ch-prc-next__rows">
            {/* MO-8: the block that moved into Now leaves Up next (ListPresence: it shrinks to .96 and fades over the quick
                beat while the rows below close up over the base beat), so the row that left is the one now in Now. */}
            <ListPresence>
              {rest.map((r) => (
                <PresenceRow as="li" key={r.id}>
                  <span className="ch-num">{r.time}</span>
                  <b>{r.title}</b>
                  <span className="ch-num">{r.line}</span>
                </PresenceRow>
              ))}
            </ListPresence>
          </ol>
        ) : (
          <p className="ch-prc-none">This is the last block.</p>
        )}
      </div>
      <Modal
        open={moving !== null}
        onClose={() => setMoving(null)}
        title={`Move the rest of practice 5 min ${moving?.by === -5 ? 'earlier' : 'later'}?`}
        width={420}
        footer={
          <>
            <Button data-ctl="CTL-P017-037" variant="ghost" onClick={() => setMoving(null)}>
              Cancel
            </Button>
            <Button data-ctl="CTL-P017-038" variant="primary" busy={busy} onClick={() => void move()}>
              Move
            </Button>
          </>
        }
      >
        <Switch label="Tell players" checked={tell} onChange={setTell} />
      </Modal>
    </section>
  );
}
