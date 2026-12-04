import { describe, expect, it } from 'vitest';
import { emptyForm, fillNines, validateScore, type NineKey, type ScoreForm } from '../score-entry';

/**
 * KB-2 (owner pick, 3 Dec 2026): the nines finish the total for you. Two of the round total and its nines decide the
 * third; the sheet fills it, shows the sum it used, never writes a field the coach typed, and leaves a disagreement
 * for `validateScore` to refuse.
 */
const form = (patch: Partial<ScoreForm>): ScoreForm => ({ ...emptyForm(), ...patch });

type Row = {
  name: string;
  start: Partial<ScoreForm>;
  filled: NineKey | null;
  typed: NineKey | 'other';
  value: string;
  nines?: boolean;
  want: { total: string; front: string; back: string; filled: NineKey | null; from: string | null };
};

const rows: Row[] = [
  {
    name: 'a total and the front nine fill the back nine',
    start: { total: '74' },
    filled: null,
    typed: 'front',
    value: '36',
    want: { total: '74', front: '36', back: '38', filled: 'back', from: '74 − 36' },
  },
  {
    name: 'a total and the back nine fill the front nine',
    start: { total: '74' },
    filled: null,
    typed: 'back',
    value: '38',
    want: { total: '74', front: '36', back: '38', filled: 'front', from: '74 − 38' },
  },
  {
    name: 'both nines and no total fill the total',
    start: { front: '36' },
    filled: null,
    typed: 'back',
    value: '38',
    want: { total: '74', front: '36', back: '38', filled: 'total', from: '36 + 38' },
  },
  {
    name: 'changing a source refills the filled field',
    start: { total: '74', front: '36', back: '38' },
    filled: 'back',
    typed: 'front',
    value: '35',
    want: { total: '74', front: '35', back: '39', filled: 'back', from: '74 − 35' },
  },
  {
    name: 'typing in the filled field makes it the coach’s',
    start: { total: '74', front: '36', back: '38' },
    filled: 'back',
    typed: 'back',
    value: '3',
    want: { total: '74', front: '36', back: '3', filled: null, from: null },
  },
  {
    name: 'emptying the filled field leaves it empty for the coach’s own number',
    start: { total: '74', front: '36', back: '38' },
    filled: 'back',
    typed: 'back',
    value: '',
    want: { total: '74', front: '36', back: '', filled: null, from: null },
  },
  {
    name: 'clearing a source empties the filled field again',
    start: { total: '74', front: '36', back: '38' },
    filled: 'back',
    typed: 'front',
    value: '',
    want: { total: '74', front: '', back: '', filled: null, from: null },
  },
  {
    name: 'a half-typed total fills nothing out of range (7 − 36)',
    start: { front: '36' },
    filled: null,
    typed: 'total',
    value: '7',
    want: { total: '7', front: '36', back: '', filled: null, from: null },
  },
  {
    name: 'a nine out of range fills nothing',
    start: { total: '74' },
    filled: null,
    typed: 'front',
    value: '5',
    want: { total: '74', front: '5', back: '', filled: null, from: null },
  },
  {
    name: 'a result out of range fills nothing (a nine of 110)',
    start: { total: '150' },
    filled: null,
    typed: 'front',
    value: '40',
    want: { total: '150', front: '40', back: '', filled: null, from: null },
  },
  {
    name: 'text that is not a whole number fills nothing',
    start: { total: '74' },
    filled: null,
    typed: 'front',
    value: '3a',
    want: { total: '74', front: '3a', back: '', filled: null, from: null },
  },
  {
    name: 'a nine-hole round has no nines to fill',
    start: { total: '38' },
    filled: null,
    typed: 'front',
    value: '18',
    nines: false,
    want: { total: '38', front: '18', back: '', filled: null, from: null },
  },
  {
    name: 'all three typed and disagreeing: nothing is written',
    start: { total: '74', front: '36' },
    filled: null,
    typed: 'back',
    value: '36',
    want: { total: '74', front: '36', back: '36', filled: null, from: null },
  },
  {
    name: 'a typed total is never overwritten by the nines',
    start: { total: '74', front: '36', back: '' },
    filled: null,
    typed: 'back',
    value: '40',
    want: { total: '74', front: '36', back: '40', filled: null, from: null },
  },
];

describe('fillNines', () => {
  it.each(rows)('$name', ({ start, filled, typed, value, nines = true, want }) => {
    const out = fillNines(form(start), filled, typed, value, nines);
    expect({ total: out.form.total, front: out.form.front, back: out.form.back, filled: out.filled, from: out.from }).toEqual(want);
  });

  it('fills only a round that was played; a withdrawal clears what it filled', () => {
    const filled = fillNines(form({ total: '74' }), null, 'front', '36', true);
    expect(filled.filled).toBe('back');
    const wd = fillNines({ ...filled.form, status: 'wd' }, filled.filled, 'other', '', true);
    expect(wd).toEqual({ form: { ...filled.form, status: 'wd', back: '' }, filled: null, from: null });
  });

  it('recomputes a restored draft from the typed fields alone', () => {
    // A draft keeps only what the coach typed; reopening fills the rest again.
    expect(fillNines(form({ total: '74', front: '36' }), null, 'other', '', true)).toMatchObject({ form: { back: '38' }, filled: 'back' });
  });

  it('a disagreement the coach typed is still refused on save', () => {
    const out = fillNines(form({ total: '74', front: '36' }), null, 'back', '36', true);
    expect(validateScore(out.form)).toEqual({ ok: false, errors: { total: 'The nines add to 72, not 74.' } });
  });

  it('what it fills always passes validateScore', () => {
    const out = fillNines(form({ total: '74' }), null, 'front', '36', true);
    expect(validateScore(out.form)).toMatchObject({ ok: true, input: { total: 74, front: 36, back: 38 } });
  });
});
