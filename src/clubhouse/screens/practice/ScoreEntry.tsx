'use client';

import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clearDrillScore, recordDrillScore } from '@/app/golf/actions/practice-scores';
import { checkScore, clampScore, formatWords, scoreText, type DrillResult, type ScoredDrill, type ScoreFormat } from '@/lib/golf/practice-scores';
import { haptic } from '../../lib/haptics';
import { chipNames } from '../../lib/names';
import { chReport } from '../../lib/track';
import { Button, IconButton } from '../../ui/Button';
import { useToast } from '../../ui/Toast';
import '../../styles/practice-scores.css';
import { Input } from '../../ui/Input';

/**
 * Practice F5, scored drills: entering a score. A coach enters anyone's in Run, for the block under way; a player enters their own
 * on their plan. Big − and + keys, the number pad for the value, and a drill's per-outcome points as quick adds. Entering again
 * replaces a score. No leaderboard: a player only ever sees their own.
 */

const key = (blockId: string, drillId: string, playerId: string) => `${blockId}:${drillId}:${playerId}`;

/** Whether the entry is still on screen when its save comes back (a haptic for a row that has gone answers nothing). */
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}

/** Parse what was typed; NaN when it isn't a whole number yet (blank included, so nothing entered never saves as a zero). */
const typed = (s: string): number => (/^-?\d{1,4}$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);

/** What the value field shows for a score: the saved value, or blank when there is none yet (never a 0 that Save would record). */
export const shown = (r: { value: number } | undefined): string => (r ? String(r.value) : '');

/** The value keys: −, the number, + ("of 10" for makes), and quick adds for a points drill's outcomes. */
export function ScoreKeypad({ format, outcomes = [], text, onText, label }: { format: ScoreFormat; outcomes?: ScoredDrill['outcomes']; text: string; onText: (s: string) => void; label: string }) {
  const n = typed(text);
  const step = (by: number) => onText(String(clampScore(format, (Number.isNaN(n) ? 0 : n) + by)));
  return (
    <div className="ch-prc-score__keys">
      <div className="ch-prc-score__pad">
        <IconButton data-ctl="CTL-P017-159" icon={Minus} label="One less" variant="secondary" size="lg" onClick={() => step(-1)} />
        <Input kind="numeric" className="ch-input ch-num ch-prc-score__val" pattern="-?[0-9]*" enterKeyHint="done" aria-label={label} value={text} onChange={(e) => onText(e.target.value)} onFocus={(e) => e.target.select()} />
        {format.type === 'makes' && <span className="ch-prc-score__of ch-num">of {format.attempts}</span>}
        <IconButton data-ctl="CTL-P017-160" icon={Plus} label="One more" variant="secondary" size="lg" onClick={() => step(1)} />
      </div>
      {format.type === 'points' && outcomes.length > 0 && (
        <div className="ch-prc-score__adds" role="group" aria-label="Add points">
          {outcomes.map((o) => (
            <Button data-ctl="CTL-P017-161" key={o.label} size="sm" className="ch-num" onClick={() => step(o.points)}>
              {`${o.label} ${o.points > 0 ? '+' : ''}${o.points}`}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Save one score through the action, in the words the page shows. */
async function save(input: { planId: string; blockId: string; drillId: string; playerId: string; value: number }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const r = await recordDrillScore(input).catch((err: unknown) => {
    chReport(err, { surface: 'practice.scores', action: 'practice.recordScore', severity: 'high' });
    return { success: false as const, error: 'Couldn’t save the score.' };
  });
  return r.success ? { ok: true, id: r.id } : { ok: false, error: r.error ?? 'Couldn’t save the score.' };
}

/**
 * Whether a score that just saved earns its own success haptic (motion audit 2026-12-03): yes, unless the save landed as practice
 * ended (Run has gone, or the clock is past the end), because PlanRun's finish says success for that moment, once.
 */
export function savedFeelsSuccess(alive: boolean, endsAt: number | undefined, now: number = Date.now()): boolean {
  return alive && !(endsAt != null && now >= endsAt);
}

/** Run's scores for the block under way: pick a player, enter, save; the next player without a score is picked for you. */
export function RunScores({ planId, blockId, drills, results, players, preview = false, endsAt }: { planId: string; blockId: string | undefined; drills: ScoredDrill[]; results: DrillResult[]; players: Array<{ id: string; name: string }>; preview?: boolean; /** When practice ends (epoch ms): a save that lands at or after it leaves the success to PlanRun. */ endsAt?: number }) {
  const here = drills.filter((d) => d.blockId === blockId);
  if (!blockId || !here.length || !players.length) return null;
  return (
    <>
      {here.map((d) => (
        <RunDrill key={d.drillId} planId={planId} drill={d} results={results} players={players} preview={preview} endsAt={endsAt} />
      ))}
    </>
  );
}

function RunDrill({ planId, drill, results, players, preview, endsAt }: { planId: string; drill: ScoredDrill; results: DrillResult[]; players: Array<{ id: string; name: string }>; preview: boolean; endsAt?: number }) {
  const toast = useToast();
  const alive = useAlive();
  const [saved, setSaved] = useState<Map<string, DrillResult>>(() => new Map(results.filter((r) => r.blockId === drill.blockId && r.drillId === drill.drillId).map((r) => [key(r.blockId, r.drillId, r.playerId), r])));
  const scoreOf = (playerId: string) => saved.get(key(drill.blockId, drill.drillId, playerId));
  const [who, setWho] = useState<string>(() => players.find((p) => !scoreOf(p.id))?.id ?? players[0]!.id);
  const [text, setText] = useState(() => shown(scoreOf(who)));
  const [busy, setBusy] = useState(false);
  const pick = (id: string) => {
    setWho(id);
    setText(shown(scoreOf(id)));
  };
  const value = typed(text);
  const bad = Number.isNaN(value) ? 'Enter a whole number.' : checkScore(drill.format, value);
  const enter = async () => {
    if (bad || busy) return;
    setBusy(true);
    const r = preview ? { ok: true as const, id: `preview-${who}` } : await save({ planId, blockId: drill.blockId, drillId: drill.drillId, playerId: who, value });
    setBusy(false);
    if (!r.ok) return toast({ tone: 'error', title: r.error });
    if (savedFeelsSuccess(alive.current, endsAt)) haptic('success');
    const next = new Map(saved).set(key(drill.blockId, drill.drillId, who), { id: r.id, planId, blockId: drill.blockId, drillId: drill.drillId, playerId: who, format: drill.format.type, value, attempts: drill.format.type === 'makes' ? drill.format.attempts : null, enteredAt: new Date().toISOString() });
    setSaved(next);
    const after = players.find((p) => p.id !== who && !next.has(key(drill.blockId, drill.drillId, p.id)));
    if (after) {
      setWho(after.id);
      setText('');
    }
  };
  const clear = async () => {
    const r = scoreOf(who);
    if (!r || busy) return;
    setBusy(true);
    const res = preview ? { success: true as const } : await clearDrillScore({ resultId: r.id }).catch((err: unknown) => {
      chReport(err, { surface: 'practice.scores', action: 'practice.clearScore', severity: 'medium' });
      return { success: false as const, error: 'Couldn’t clear the score.' };
    });
    setBusy(false);
    if (!res.success) return toast({ tone: 'error', title: res.error ?? 'Couldn’t clear the score.' });
    const next = new Map(saved);
    next.delete(key(drill.blockId, drill.drillId, who));
    setSaved(next);
    setText('');
  };
  const done = players.filter((p) => scoreOf(p.id)).length;
  const chips = chipNames(players.map((p) => p.name));
  const current = scoreOf(who);
  return (
    <div className="ch-prc-score is-run" role="group" aria-label={`Scores for ${drill.name}`} data-ch="run-scores">
      <header className="ch-prc-run__h">
        <h2>Scores</h2>
        <span className="ch-num">
          {done} of {players.length} in
        </span>
      </header>
      <p className="ch-prc-score__what">
        <b>{drill.name}</b> <span>{[formatWords(drill.format), drill.format.best].filter(Boolean).join(' · ')}</span>
      </p>
      <div className="ch-hscroll ch-pills ch-prc-score__who" role="group" aria-label="Player">
        {players.map((p, i) => {
          const s = scoreOf(p.id);
          return (
            <button data-ctl="CTL-P017-162" key={p.id} type="button" className="ch-pill" aria-pressed={p.id === who} onClick={() => pick(p.id)}>
              {chips[i]}
              {s && <span className="ch-num"> · {scoreText(s)}</span>}
            </button>
          );
        })}
      </div>
      <ScoreKeypad format={drill.format} outcomes={drill.outcomes} text={text} onText={setText} label={`Score for ${players.find((p) => p.id === who)?.name ?? 'player'}`} />
      <div className="ch-prc-score__act">
        {current && (
          <Button data-ctl="CTL-P017-163" variant="ghost" busy={busy} onClick={() => void clear()}>
            Clear
          </Button>
        )}
        <Button data-ctl="CTL-P017-114" variant="primary" busy={busy} disabled={!!bad} onClick={() => void enter()}>
          {current ? 'Update' : 'Save'}
        </Button>
      </div>
      {bad && !Number.isNaN(value) && <p className="ch-prc-note">{bad}</p>}
    </div>
  );
}

/** A player's own scores on their plan: one row per scored drill, with their last few for that drill. */
export function PlayerScores({ planId, playerId, drills, results, preview = false }: { planId: string; playerId: string; drills: ScoredDrill[]; results: DrillResult[]; preview?: boolean }) {
  if (!drills.length) return null;
  return (
    <section className="art ch-prc-score is-player" aria-label="Your scores" data-ch="player-scores">
      <h2 className="ch-prc-score__title">Your scores</h2>
      {drills.map((d) => (
        <PlayerDrill key={`${d.blockId}:${d.drillId}`} planId={planId} playerId={playerId} drill={d} results={results.filter((r) => r.drillId === d.drillId)} preview={preview} />
      ))}
      <p className="ch-prc-score__note">Only you and your coaches see your scores.</p>
    </section>
  );
}

function PlayerDrill({ planId, playerId, drill, results, preview }: { planId: string; playerId: string; drill: ScoredDrill; results: DrillResult[]; preview: boolean }) {
  const toast = useToast();
  const alive = useAlive();
  const today = results.find((r) => r.planId === planId && r.blockId === drill.blockId);
  const [text, setText] = useState(() => shown(today));
  const [savedValue, setSavedValue] = useState<number | null>(today?.value ?? null);
  const [busy, setBusy] = useState(false);
  const value = typed(text);
  const bad = Number.isNaN(value) ? 'Enter a whole number.' : checkScore(drill.format, value);
  const earlier = results.filter((r) => !(r.planId === planId && r.blockId === drill.blockId));
  const enter = async () => {
    if (bad || busy) return;
    setBusy(true);
    const r = preview ? { ok: true as const, id: 'preview' } : await save({ planId, blockId: drill.blockId, drillId: drill.drillId, playerId, value });
    setBusy(false);
    if (!r.ok) return toast({ tone: 'error', title: r.error });
    if (alive.current) haptic('success');
    setSavedValue(value);
  };
  return (
    <div className="ch-prc-score__row">
      <p className="ch-prc-score__what">
        <b>{drill.name}</b> <span>{[formatWords(drill.format), drill.format.best].filter(Boolean).join(' · ')}</span>
      </p>
      <ScoreKeypad format={drill.format} outcomes={drill.outcomes} text={text} onText={setText} label={`Your score for ${drill.name}`} />
      <div className="ch-prc-score__act">
        {savedValue !== null && savedValue === value && <span className="ch-prc-score__ok">Saved</span>}
        <Button data-ctl="CTL-P017-115" variant={savedValue === null ? 'primary' : 'secondary'} busy={busy} disabled={!!bad || savedValue === value} onClick={() => void enter()}>
          {savedValue === null ? 'Save' : 'Update'}
        </Button>
      </div>
      {earlier.length > 0 && <p className="ch-prc-score__last ch-num">Last: {earlier.map(scoreText).join(' · ')}</p>}
    </div>
  );
}
