import { act, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useChangedValue, type ChChange } from '../changed-value';

/** Earned change (motion audit 2026-12-03): a change is reported only after mount, never on first paint. */
function Probe<T>({ value, persistKey, seen }: { value: T; persistKey?: string; seen: ChChange<T>[] }) {
  const change = useChangedValue(value, { persistKey });
  seen.push(change);
  return <span data-seq={change.seq}>{String(value)}</span>;
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  window.localStorage.clear();
  document.body.innerHTML = '';
});

describe('useChangedValue', () => {
  it('reports nothing on first paint', () => {
    const seen: ChChange<number>[] = [];
    const { container } = render(<Probe value={4} seen={seen} />);
    expect(seen.every((c) => c.seq === 0 && c.from === undefined)).toBe(true);
    expect(container.querySelector('span')!.dataset.seq).toBe('0');
  });

  it('reports each real change after mount, with the value before it, before paint', () => {
    const seen: ChChange<number>[] = [];
    const { container, rerender } = render(<Probe value={4} seen={seen} />);
    rerender(<Probe value={4} seen={seen} />);
    expect(container.querySelector('span')!.dataset.seq).toBe('0');
    rerender(<Probe value={7} seen={seen} />);
    expect(seen.at(-1)).toEqual({ from: 4, seq: 1 });
    expect(container.querySelector('span')!.dataset.seq).toBe('1');
    rerender(<Probe value={2} seen={seen} />);
    expect(seen.at(-1)).toEqual({ from: 7, seq: 2 });
  });

  it('takes an equality: equal values are no change', () => {
    function Eq({ value, seen }: { value: { n: number }; seen: ChChange<{ n: number }>[] }) {
      const change = useChangedValue(value, { equals: (a, b) => a.n === b.n });
      seen.push(change);
      return null;
    }
    const seen: ChChange<{ n: number }>[] = [];
    const { rerender } = render(<Eq value={{ n: 1 }} seen={seen} />);
    rerender(<Eq value={{ n: 1 }} seen={seen} />);
    expect(seen.at(-1)!.seq).toBe(0);
    rerender(<Eq value={{ n: 2 }} seen={seen} />);
    expect(seen.at(-1)).toEqual({ from: { n: 1 }, seq: 1 });
  });

  describe('persistKey: once per new value since the last view', () => {
    it('a client mount with a different stored value reports one change from it, then records the new one', () => {
      window.localStorage.setItem('ch-seen:hours', '6');
      const seen: ChChange<number>[] = [];
      render(<Probe value={9} persistKey="hours" seen={seen} />);
      expect(seen.at(-1)).toEqual({ from: 6, seq: 1 });
      expect(window.localStorage.getItem('ch-seen:hours')).toBe('9');
    });

    it('the same stored value, or none, reports nothing and records the value', () => {
      window.localStorage.setItem('ch-seen:hours', '9');
      const seen: ChChange<number>[] = [];
      render(<Probe value={9} persistKey="hours" seen={seen} />);
      expect(seen.at(-1)!.seq).toBe(0);
      const fresh: ChChange<number>[] = [];
      render(<Probe value={3} persistKey="goal" seen={fresh} />);
      expect(fresh.at(-1)!.seq).toBe(0);
      expect(window.localStorage.getItem('ch-seen:goal')).toBe('3');
    });

    it('a hydrating mount never rewinds the server value: it only records it', async () => {
      window.localStorage.setItem('ch-seen:hours', '6');
      const server: ChChange<number>[] = [];
      const html = renderToString(<Probe value={9} persistKey="hours" seen={server} />);
      const host = document.createElement('div');
      host.innerHTML = html;
      document.body.append(host);
      const seen: ChChange<number>[] = [];
      await act(async () => {
        hydrateRoot(host, <Probe value={9} persistKey="hours" seen={seen} />);
      });
      expect(seen.every((c) => c.seq === 0)).toBe(true);
      expect(window.localStorage.getItem('ch-seen:hours')).toBe('9');
    });

    it('changes while mounted are recorded too', () => {
      const seen: ChChange<number>[] = [];
      const { rerender } = render(<Probe value={1} persistKey="ring" seen={seen} />);
      rerender(<Probe value={2} persistKey="ring" seen={seen} />);
      expect(seen.at(-1)).toEqual({ from: 1, seq: 1 });
      expect(window.localStorage.getItem('ch-seen:ring')).toBe('2');
    });
  });
});
