'use client';

import { useState } from 'react';
import { setOwnWorkDone } from '@/app/golf/actions/practice-makeups';
import type { ChOwnWorkItem } from '../../data/practice-followup';
import { Checkbox } from '../../ui/Checkbox';
import { useToast } from '../../ui/Toast';
import { chReport } from '../../lib/track';
import '../../styles/practice-followup.css';

/**
 * RULES F3: the player's own Own work lines on their plan page, each with a check. A tap marks it at once and puts it back if
 * the save fails, with a toast. Only the player's own lines ever reach here (the read is their own rows).
 */
export function OwnWorkCheck({ planId, items, preview = false }: { planId: string; items: ChOwnWorkItem[]; preview?: boolean }) {
  const toast = useToast();
  const [done, setDone] = useState<Record<string, boolean>>(() => Object.fromEntries(items.map((i) => [i.blockId, i.done])));
  const [busy, setBusy] = useState<string | null>(null);
  if (!items.length) return null;
  const count = items.filter((i) => done[i.blockId]).length;
  const mark = async (blockId: string, next: boolean) => {
    setDone((d) => ({ ...d, [blockId]: next }));
    if (preview) return;
    setBusy(blockId);
    const r = await setOwnWorkDone({ planId, blockId, done: next }).catch((err: unknown) => {
      chReport(err, { surface: 'practice.ownwork', action: 'practice.ownWorkDone', severity: 'medium' });
      return { success: false as const, error: 'Couldn’t mark it done. Try again.' };
    });
    setBusy(null);
    if (!r.success) {
      setDone((d) => ({ ...d, [blockId]: !next }));
      toast({ tone: 'error', code: 'CH-17010', title: r.error ?? 'Couldn’t mark it done. Try again.' });
    }
  };
  return (
    <section className="art ch-prc-own" aria-labelledby="ch-prc-own-h">
      <header className="ch-prc-own__h">
        <h2 id="ch-prc-own-h">Your own work</h2>
        <span className="ch-num" aria-live="polite">
          {count} of {items.length} done
        </span>
      </header>
      <ul className="ch-prc-own__list">
        {items.map((i) => (
          <li key={i.blockId} data-done={done[i.blockId] ? 'true' : undefined}>
            <Checkbox checked={!!done[i.blockId]} disabled={busy === i.blockId} onChange={(next) => void mark(i.blockId, next)}>
              {i.line}
            </Checkbox>
          </li>
        ))}
      </ul>
    </section>
  );
}
