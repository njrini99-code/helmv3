'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { publishPracticePlan } from '@/app/golf/actions/practice-publish';
import { savePracticePlan } from '@/app/golf/actions/practice-plans';
import { pathFor, type PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { formatWith } from '../../lib/dates';
import { plural } from '../../lib/plural';
import { Button } from '../../ui/Button';
import { Modal } from '../../ui/Modal';
import { Switch } from '../../ui/Switch';
import { useToast } from '../../ui/Toast';
import { chReport } from '../../lib/track';
import { stepLength } from './builder/builder-model';
import type { ChPlanScores } from '../../data/practice-scores';
import { RunScores } from './ScoreEntry';

const QUARTER = 15 * 60_000;

/** From 15 minutes before the start until the end. */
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
 * Run (N-00 4.12), a coach's during practice: where each group is now and next, two buttons that move the rest of
 * practice, and the rest of the day beside it (under it on a phone). A move saves and republishes in one step; telling
 * players is off by default, because players watching the page see it update.
 */
/**
 * `body` is the live version, what players have (R13): Run never shows a coach's unpublished edit as Up next. `edited`: the draft
 * holds edits players don't have. A shift saves a body and publishes it, and the save would replace those edits (or publish them),
 * so Shift is off until the coach publishes or discards them (audit 1 Dec 2026, P1).
 */
export function PlanRun({ planId, title, version, body, draft, start, zone, serverNow, edited = false, scores = null }: { planId: string; title: string; version: number; body: PlanBodyV2; draft?: PlanBodyV2; start: Date; zone: string; serverNow: number; edited?: boolean; /** Practice F5: the plan's scored drills, for the block under way. */ scores?: ChPlanScores | null }) {
  const router = useRouter();
  const toast = useToast();
  const [now, setNow] = useState(serverNow);
  const [moving, setMoving] = useState<-5 | 5 | null>(null);
  const [tell, setTell] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const total = body.variants.main.blocks.reduce((n, b) => n + b.len, 0);
  if (!runWindowOpen(now, start, total)) return null;
  const clock = (d: Date) => formatWith(d, { hour: 'numeric', minute: '2-digit', timeZone: zone });
  const rows = runRows(body, start, now);
  const blocks = body.variants.main.blocks;
  const index = currentBlockIndex(body, start, now);
  const startsAt = start.getTime() + blocks.slice(0, index).reduce((n, b) => n + b.len, 0) * 60_000;
  const nextEnd = Math.min(...rows.flatMap((r) => (r.now ? [r.now.end.getTime()] : [])));
  const inMin = Number.isFinite(nextEnd) ? Math.max(1, Math.ceil((nextEnd - now) / 60_000)) : null;
  // The column's clock, as the sheet prints it: no AM or PM. The end of practice says the period once.
  const rest = restOfPractice(body, start, index, (d) => clock(d).replace(/\s?[AP]M$/, ''));
  const endsAt = clock(new Date(start.getTime() + total * 60_000));
  const move = async () => {
    if (!moving || edited) return;
    setBusy(true);
    // The stored draft is shifted, not the live copy: with no edits pending they are the same plan, and only the draft keeps Own work lines.
    const next = shiftBody(draft ?? body, currentBlockIndex(body, start, now), moving);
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
    <section className="ch-prc-run" aria-label="Run practice">
      <div className="ch-prc-run__card">
        <header className="ch-prc-run__h">
          <h2>Now</h2>
          {inMin !== null && now >= start.getTime() && <span className="ch-num">{blocks[index]?.kind === 'stations' ? 'Rotate' : 'Next'} in {inMin} min</span>}
        </header>
        <div className="ch-prc-run__now">
          <b>{blocks[index]?.title}</b>
          <span className="ch-num">
            {clock(new Date(startsAt))} to {clock(new Date(startsAt + (blocks[index]?.len ?? 0) * 60_000))}
          </span>
        </div>
        <ul className="ch-prc-run__groups">
          {rows.map((r) => (
            <li key={r.id}>
              {r.letter ? <i className={`ch-prc-disc g-${r.letter}`} role="img" aria-label={`Group ${r.letter}`}>{r.letter}</i> : <span />}
              <span>
                <b>{r.now?.place ?? 'Done'}</b>
                {r.now && <small className="ch-num">Now, until {clock(r.now.end)}</small>}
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
        {scores && <RunScores planId={planId} blockId={blocks[index]?.id} drills={scores.drills} results={scores.results} players={body.players.flatMap((id) => (scores.names[id] ? [{ id, name: scores.names[id]! }] : []))} preview={planId === 'preview'} />}
        <div className="ch-prc-run__a" role="group" aria-label="Shift the rest of practice">
          <span>Shift the rest</span>
          <Button data-ctl="CTL-P017-035" className="ch-num" disabled={edited} onClick={() => setMoving(-5)} aria={{ label: '5 min earlier' }}>
            5 min earlier
          </Button>
          <Button data-ctl="CTL-P017-036" className="ch-num" disabled={edited} onClick={() => setMoving(5)} aria={{ label: 'Shift the rest 5 min later' }}>
            5 min later
          </Button>
        </div>
        {edited && <p className="ch-prc-note" data-ch="run-shift-held">Publish or discard your edits to shift the rest of practice.</p>}
      </div>
      <div className="ch-prc-run__rest" role="group" aria-labelledby="ch-prc-run-rest">
        <header className="ch-prc-run__h">
          <h2 id="ch-prc-run-rest">Up next</h2>
          <span className="ch-num">Ends {endsAt}</span>
        </header>
        {rest.length > 0 ? (
          <ol className="ch-prc-next__rows">
            {rest.map((r) => (
              <li key={r.id}>
                <span className="ch-num">{r.time}</span>
                <b>{r.title}</b>
                <span className="ch-num">{r.line}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ch-prc-none">This is the last block.</p>
        )}
      </div>
      <Modal
        open={moving !== null}
        onClose={() => setMoving(null)}
        title={`Move the rest of practice 5 min ${moving === -5 ? 'earlier' : 'later'}?`}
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
