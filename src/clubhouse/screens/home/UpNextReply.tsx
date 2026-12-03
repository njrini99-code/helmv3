'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { respondToEvent } from '@/app/golf/actions/calendar-events';
import type { ChHomeEvent } from '../../data/home';
import { haptic } from '../../lib/haptics';
import { useChReducedMotion } from '../../lib/reduced-motion';
import { useSlidePlate } from '../../lib/slide-plate';
import { normalise, useAction, type ActionCopy, type ActionResult, type ServerResult } from '../../lib/use-action';
import { radioKeys, rovingRadios } from '../hub/radio';

/**
 * NA-7 (owner pick, 3 Dec 2026; an owner exception to "Player Home stays as it shipped on 28 Oct"): the player answers
 * the event Up next asks them about from Home, as from Team Hub. Same write as the Hub's (respondToEvent, the one RSVP
 * path: src/lib/calendar/rsvp.ts), same words and failure code (CH-10001). The chosen answer shows at once and goes back
 * if the server refuses; a refused reply says so in the toast. Once answered the row stays on the card while it is on
 * screen, so the answer can still be changed; the next visit shows the card's own badge (You're going) instead.
 */
export type ChReply = 'accepted' | 'tentative' | 'declined';
export type ChReplyWrite = (eventId: string, status: ChReply) => Promise<ServerResult>;

const REPLIES: Array<[ChReply, string]> = [
  ['accepted', 'Going'],
  ['tentative', 'Maybe'],
  ['declined', 'Can’t'],
];

const LIVE_REPLY: ChReplyWrite = (eventId, status) => respondToEvent(eventId, status) as Promise<ServerResult>;

/** A second tap while a reply is out is refused by the gate, quietly (the Hub's quietBusy). */
function quietBusy(result: ActionResult, copy: ActionCopy): ActionCopy {
  return !result.success && result.error === 'busy' ? { ...copy, quiet: true } : copy;
}

/** Whether Up next asks the player to reply here: their own reply is still due, and it is an event (a trip has no reply). */
export function asksForReply(e: ChHomeEvent): boolean {
  return e.mine === 'needed' && !e.trip;
}

export function UpNextReply({ e, onAnswered, write = LIVE_REPLY }: {
  e: ChHomeEvent;
  /** The card keeps the row once an answer is in (the refreshed event no longer says `needed`). */
  onAnswered?: () => void;
  write?: ChReplyWrite;
}) {
  const router = useRouter();
  const [mine, setMine] = useState<ChReply | null>(null);
  // The answer the server last took: the way back after a refusal (a toast's Retry runs an earlier render's action).
  const confirmed = useRef<ChReply | null>(null);
  const save = useAction(
    'home.reply',
    async (answer: ChReply) => {
      setMine(answer);
      const res = await write(e.id, answer);
      if (normalise(res).success) {
        confirmed.current = answer;
        onAnswered?.();
        router.refresh();
      } else {
        setMine(confirmed.current);
      }
      return res;
    },
    (answer) => ({
      done: answer === 'accepted' ? `You’re going to ${e.title}` : answer === 'tentative' ? `Marked maybe for ${e.title}` : `Your coach knows you can’t make ${e.title}`,
      failed: `Couldn’t send your reply for ${e.title}`,
      code: 'CH-10001',
    }),
    quietBusy,
  );
  const group = useRef<HTMLSpanElement | null>(null);
  const bindGroup = useCallback((el: HTMLSpanElement | null) => {
    group.current = el;
    rovingRadios(el);
  }, []);
  // The chosen answer's plate slides from the one it left, as on Team Hub (L2); under Reduce Motion it fades in.
  useSlidePlate(group, '[aria-checked="true"] > .ch-hm-reply__plate', mine, { reduced: useChReducedMotion(), tween: 'thumb', ink: '.ch-hm-reply button' });
  return (
    <div className="ch-hm-reply__row">
      <span className="ch-hm-reply" role="radiogroup" tabIndex={-1} ref={bindGroup} onKeyDown={radioKeys(false)} aria-label={`Your reply for ${e.title}`} aria-busy={save.pending}>
        {REPLIES.map(([answer, label]) => (
          <button data-ctl="CTL-P002-078" key={answer} type="button" role="radio" aria-checked={mine === answer} disabled={save.pending} onClick={() => {
            if (mine === answer) return;
            haptic('select');
            void save.run(answer);
          }}>
            {mine === answer && <span className="ch-hm-reply__plate" aria-hidden="true" />}
            <span className="ch-hm-reply__w">{label}</span>
          </button>
        ))}
      </span>
      {save.pending && <span className="ch-sr-only" role="status">Sending reply for {e.title}</span>}
    </div>
  );
}
