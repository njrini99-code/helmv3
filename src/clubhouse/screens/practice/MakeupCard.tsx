'use client';

import { RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { completePracticeMakeup } from '@/app/golf/actions/practice-makeups';
import type { ChMyMakeup } from '../../data/practice-followup';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { useToast } from '../../ui/Toast';
import { chReport } from '../../lib/track';
import { useChPhone } from '../../lib/use-phone';
import '../../styles/practice-followup.css';

/**
 * RULES F4, the player's side: each make-up their coach sent, on Practice home ("Make-up · due Fri"), with what to do and
 * Mark done. There is no page of its own: the card is the make-up.
 */
export function MakeupCards({ items, preview = false }: { items: ChMyMakeup[]; preview?: boolean }) {
  const phone = useChPhone();
  if (!items.length) return null;
  return (
    <section className="ch-prc-sec" aria-labelledby="ch-prc-mk">
      <h2 id="ch-prc-mk">Make-ups</h2>
      <div className={'ch-prc-mk' + (phone ? ' is-phone' : '')}>
        {items.map((m) => (
          <MakeupCard key={m.id} item={m} preview={preview} />
        ))}
      </div>
    </section>
  );
}

function MakeupCard({ item, preview }: { item: ChMyMakeup; preview: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [done, setDone] = useState(item.done);
  const [busy, setBusy] = useState(false);
  const mark = async (next: boolean) => {
    if (preview) return setDone(next);
    setBusy(true);
    const r = await completePracticeMakeup({ planId: item.id, done: next }).catch((err: unknown) => {
      chReport(err, { surface: 'practice.makeups', action: 'practice.makeupDone', severity: 'medium' });
      return { success: false as const, error: 'Couldn’t mark the make-up done. Try again.' };
    });
    setBusy(false);
    if (!r.success) return toast({ tone: 'error', code: 'CH-17010', title: r.error ?? 'Couldn’t mark the make-up done. Try again.' });
    setDone(next);
    router.refresh();
  };
  return (
    <article className="art ch-prc-mk__card" data-done={done ? 'true' : undefined} aria-labelledby={`ch-mk-${item.id}`}>
      <header className="ch-prc-mk__h">
        <div>
          <span className="ch-prc-mk__k">Make-up · {item.due}</span>
          <h3 id={`ch-mk-${item.id}`}>{item.title.replace(/^Make-up · /, '')}</h3>
          <span className="ch-num ch-prc-fu__m">{item.minutes} min</span>
        </div>
        {done ? <Badge tone="positive">Done</Badge> : item.overdue ? <Badge tone="warning">Overdue</Badge> : null}
      </header>
      {!done && item.stops && item.stops.length > 0 && (
        <ol className="ch-prc-mk__stops">
          {item.stops.map((s) => (
            <li key={s.key}>
              <span className="ch-num ch-prc-fu__m">{s.minutes} min</span>
              <div>
                <div className="pl">{s.title}</div>
                {(s.line || s.place) && <div className="dr">{[s.line, s.place].filter(Boolean).join(' · ')}</div>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {done ? (
        <Button data-ctl="CTL-P017-109" variant="ghost" size="sm" leftIcon={RotateCcw} busy={busy} onClick={() => void mark(false)} className="ch-prc-mk__go">
          Not done yet
        </Button>
      ) : (
        <Button data-ctl="CTL-P017-110" variant="primary" busy={busy} onClick={() => void mark(true)} className="ch-prc-mk__go">
          Mark done
        </Button>
      )}
    </article>
  );
}
