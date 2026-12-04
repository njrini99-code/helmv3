'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChConv, ChMsg } from '../model';
import type { ChMessagesApi } from '../api/types';
import { personOf } from '../person-of';
import { FORMER_MEMBER } from '../../../lib/person-fallback';

/** What the thread has already accounted for: every id seen, and which one was last. */
export interface ArrivalSeen {
  conv: string;
  ids: Set<string>;
  last: string | null;
  /** The thread had finished loading when this was taken, so an empty list really is an empty conversation. */
  settled: boolean;
}

/**
 * The message to announce, or null. Only a message from someone else that lands at the END of a list the thread already
 * showed is news (CH-7601). Nothing is said for the first load, a conversation switch (or a list still holding the previous
 * conversation's rows), older history loading above, a refetch that brings back the same rows, or your own send and its
 * server echo. Pure, so `seen` is updated by the caller with `nextSeen`.
 */
export function arrivalToAnnounce(seen: ArrivalSeen | null, conv: string, msgs: readonly ChMsg[], loading: boolean): ChMsg | null {
  // Until the thread's first load has finished, whatever lands is the thread opening (a cached copy topped up by the read).
  if (!seen || seen.conv !== conv || !seen.settled) return null;
  const last = msgs[msgs.length - 1];
  if (!last || last.mine || last.deleted || seen.ids.has(last.id)) return null;
  // The list grew at its end: the row that was last is still here, above the new one. A list that no longer holds it is
  // a different list (another conversation's rows, a reload), and saying its last message would be noise. A conversation
  // that had loaded empty grows to exactly one row when its first message arrives (a backlog loading lands as many).
  const grew = seen.last != null ? msgs.some((m) => m.id === seen.last) : !loading && seen.ids.size === 0 && msgs.length === 1;
  return grew ? last : null;
}

export function nextSeen(seen: ArrivalSeen | null, conv: string, msgs: readonly ChMsg[], loading: boolean): ArrivalSeen {
  const settled = !loading;
  // A new conversation, or one whose earlier copy was taken mid-load, starts over from what is on screen.
  if (!seen || seen.conv !== conv) return { conv, ids: new Set(msgs.map((m) => m.id)), last: msgs[msgs.length - 1]?.id ?? null, settled };
  const ids = new Set(seen.ids);
  for (const m of msgs) ids.add(m.id);
  return { conv, ids, last: msgs[msgs.length - 1]?.id ?? null, settled: seen.settled || settled };
}

/** How the arrival is spoken: who, then what ("Eli: Bus at 6"). */
export function arrivalWords(api: Pick<ChMessagesApi, 'directory' | 'members'>, conv: Pick<ChConv, 'group' | 'title'>, m: ChMsg): string {
  const who = personOf(api, m.senderId)?.name ?? (conv.group ? FORMER_MEMBER : conv.title);
  const what = m.poll ? `Poll: ${m.text}` : m.text || (m.hasAttachments ? 'Attachment' : 'Message');
  return `${who}: ${what}`;
}

/**
 * The open thread's announcement (CH-7601): the newest message someone else sent, once, for the thread's polite log, which is
 * mounted with the thread and starts empty. The scroller itself is not live, so opening a thread (its skeleton giving way
 * to the messages) or switching conversations reads nothing aloud. `seq` changes with each arrival, so two arrivals with
 * the same words are each said.
 */
export function useArrivalAnnouncement(api: Pick<ChMessagesApi, 'msgs' | 'msgsLoading' | 'directory' | 'members'>, conv: Pick<ChConv, 'id' | 'group' | 'title'>): { seq: number; text: string } {
  const [said, setSaid] = useState({ seq: 0, text: '' });
  const seen = useRef<ArrivalSeen | null>(null);
  const { msgs, msgsLoading } = api;
  useEffect(() => {
    const m = arrivalToAnnounce(seen.current, conv.id, msgs, msgsLoading);
    seen.current = nextSeen(seen.current, conv.id, msgs, msgsLoading);
    if (m) setSaid((s) => ({ seq: s.seq + 1, text: arrivalWords(api, conv, m) }));
    // `api` and `conv` are read only for the words of a message that just arrived; the list and the conversation drive it.
  }, [msgs, msgsLoading, conv.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return said;
}
