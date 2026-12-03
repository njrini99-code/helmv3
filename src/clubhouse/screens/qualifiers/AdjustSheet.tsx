'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChQCandidate } from '../../data/qualifiers';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { Modal } from '../../ui/Modal';
import { Segmented } from '../../ui/Segmented';
import { Select } from '../../ui/Select';
import { useToast } from '../../ui/Toast';
import { normalise, useAction } from '../../lib/use-action';
import type { ChQSelectionWrites } from './writes';
import { Input, Textarea } from '../../ui/Input';

type Mode = 'correct' | 'withdrawn' | 'disqualified' | 'entered';

/**
 * Adjust a player (qualifiers audit 2026-12-02): correct or enter one of their qualifier rounds with a note (Q1), mark
 * them withdrawn or disqualified with a reason (Q10), or put them back in the field. Coach only; the squad must not be
 * confirmed (the server refuses otherwise). One sheet, one primary action.
 */
export function AdjustSheet({
  open,
  qualifierId,
  numRounds,
  candidates,
  initial,
  writes,
  onClose,
  onDone,
}: {
  open: boolean;
  qualifierId: string;
  numRounds: number;
  candidates: ChQCandidate[];
  initial: string | null;
  writes: Pick<ChQSelectionWrites, 'correct' | 'setEntryStatus'>;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [playerId, setPlayerId] = useState<string>(initial ?? candidates[0]?.playerId ?? '');
  const who = candidates.find((c) => c.playerId === playerId) ?? null;
  const [mode, setMode] = useState<Mode>('correct');
  const [round, setRound] = useState('1');
  const [total, setTotal] = useState('');
  const [toPar, setToPar] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPlayerId(initial ?? candidates[0]?.playerId ?? '');
    setTried(false);
    setNote('');
    // Opens on what fits: a player out of the field is offered "back in the field".
  }, [open, initial, candidates]);
  useEffect(() => {
    setMode(who?.out === 'withdrawn' || who?.out === 'disqualified' ? 'entered' : 'correct');
  }, [who?.playerId, who?.out]);
  useEffect(() => {
    // The strokes start from what the board has for that round (a correction included).
    const had = who?.slots?.[Number(round) - 1];
    setTotal(had != null ? String(had) : '');
    setToPar('');
  }, [who?.playerId, round, who?.slots]);

  const strokes = Number(total);
  const par = Number(toPar);
  const why = note.trim();
  const errors = {
    total: mode === 'correct' && !(Number.isInteger(strokes) && strokes >= 18 && strokes <= 200) ? 'Strokes, a whole number' : null,
    toPar: mode === 'correct' && (toPar.trim() === '' || !Number.isInteger(par) || par < -40 || par > 130) ? 'To par, a whole number such as 4 or -2' : null,
    note: mode !== 'entered' && (why.length === 0 || why.length > (mode === 'correct' ? 500 : 300)) ? (mode === 'correct' ? 'Say why the score changed' : 'Give a reason') : null,
  };
  const valid = !!who && !errors.total && !errors.toPar && !errors.note;

  const save = useAction(
    'qualifiers.adjustPlayer',
    async () => {
      if (!who) return { success: false };
      const res =
        mode === 'correct'
          ? await writes.correct!(qualifierId, { playerId: who.playerId, round: Number(round), total: strokes, toPar: par, note: why })
          : await writes.setEntryStatus!(qualifierId, who.playerId, mode, mode === 'entered' ? null : why);
      const landed = normalise(res);
      if (landed.success) {
        if ((landed.data as { notified?: boolean } | undefined)?.notified === false) {
          toast({ title: `${who.name} wasn’t told`, tone: 'error', body: 'The score is corrected. Let them know yourself.', code: 'CH-09014' });
        }
        onDone();
      }
      return res;
    },
    () => ({
      done: mode === 'correct' ? `Round ${round} corrected for ${who?.name ?? 'the player'}` : mode === 'entered' ? `${who?.name ?? 'The player'} is back in the field` : `${who?.name ?? 'The player'} marked ${mode === 'withdrawn' ? 'withdrew' : 'disqualified'}`,
      failed: 'Couldn’t save the change',
      hint: 'Nothing changed. Try again.',
      code: 'CH-09013',
    }),
  );

  const options: Array<{ value: Mode; label: string }> = who?.out === 'withdrawn' || who?.out === 'disqualified'
    ? [
        { value: 'entered', label: 'Back in the field' },
        { value: 'correct', label: 'Correct a score' },
      ]
    : [
        { value: 'correct', label: 'Correct a score' },
        { value: 'withdrawn', label: 'Withdrew' },
        { value: 'disqualified', label: 'Disqualified' },
      ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={480}
      icon={SlidersHorizontal}
      title="Adjust a player"
      description="A correction changes this qualifier’s board only; the round as played stays in the player’s history. The player is told."
      footer={
        <>
          <Button data-ctl="CTL-P009-067" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button data-ctl="CTL-P009-068"
            variant="primary"
            feel={null}
            busy={save.pending}
            onClick={() => {
              setTried(true);
              if (valid) void save.run();
            }}
          >
            {save.pending ? 'Saving…' : mode === 'correct' ? 'Save correction' : mode === 'entered' ? 'Put back in the field' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="ch-qfs-adjust">
        <Field label="Player">
          {(c) => (
            <Select
              id={c.id}
              value={playerId}
              options={candidates.map((x) => ({ value: x.playerId, label: x.name }))}
              onChange={(v) => setPlayerId(v)}
            />
          )}
        </Field>
        {options.length > 1 && <Segmented label="What changed" value={mode} options={options} onChange={setMode} block />}
        {mode === 'correct' && (
          <>
            <Field label="Round">
              {(c) => (
                <Select
                  id={c.id}
                  value={round}
                  options={Array.from({ length: Math.max(1, numRounds) }, (_, i) => ({ value: String(i + 1), label: `Round ${i + 1}` }))}
                  onChange={(v) => setRound(v)}
                />
              )}
            </Field>
            <div className="ch-qfs-adjust__pair">
              <Field label="Strokes" error={tried ? errors.total : null}>
                {(c) => <Input kind="numeric" {...c} className="ch-input ch-num" value={total} onChange={(e) => setTotal(e.target.value.trim())} />}
              </Field>
              <Field label="To par" error={tried ? errors.toPar : null}>
                {(c) => <Input kind="numeric" {...c} className="ch-input ch-num" placeholder="e.g. 4 or -2" value={toPar} onChange={(e) => setToPar(e.target.value.trim())} />}
              </Field>
            </div>
          </>
        )}
        {mode !== 'entered' && (
          <Field label={mode === 'correct' ? 'Note' : 'Reason'} error={tried ? errors.note : null} count={note.length} max={mode === 'correct' ? 500 : 300}>
            {(c) => <Textarea kind="notes" {...c} className="ch-input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
        )}
      </div>
    </Modal>
  );
}
