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
 * The messages to announce, oldest first. Only messages from someone else that land at the END of a list the thread already
 * showed are news (CH-7601). Nothing is said for the first load, a conversation switch (or a list still holding the previous
 * conversation's rows), older history loading above, a refetch that brings back the same rows, or your own send and its
 * server echo. MSG-7: when two arrive together, both are said, in order. Pure, so `seen` is updated by the caller with
 * `nextSeen`.
 */
export function arrivalsToAnnounce(seen: ArrivalSeen | null, conv: string, msgs: readonly ChMsg[], loading: boolean): ChMsg[] {
  // Until the thread's first load has finished, whatever lands is the thread opening (a cached copy topped up by the read).
  if (!seen || seen.conv !== conv || !seen.settled || !msgs.length) return [];
  // The list grew at its end: the row that was last is still here, above the new ones. A list that no longer holds it is
  // a different list (another conversation's rows, a reload), and saying its messages would be noise. A conversation
  // that had loaded empty grows to exactly one row when its first message arrives (a backlog loading lands as many).
  let from: number;
  if (seen.last != null) {
    const at = msgs.findIndex((m) => m.id === seen.last);
    if (at < 0) return [];
    from = at + 1;
  } else {
    if (loading || seen.ids.size !== 0 || msgs.length !== 1) return [];
    from = 0;
  }
  return msgs.slice(from).filter((m) => !m.mine && !m.deleted && !seen.ids.has(m.id));
}

/** The newest of `arrivalsToAnnounce`, or null. */
export function arrivalToAnnounce(seen: ArrivalSeen | null, conv: string, msgs: readonly ChMsg[], loading: boolean): ChMsg | null {
  return arrivalsToAnnounce(seen, conv, msgs, loading).at(-1) ?? null;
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

/** MSG-7: how many arrivals the log holds at once, and how long each stays before it is taken out (unspoken). */
export const ARRIVAL_QUEUE_MAX = 3;
export const ARRIVAL_HOLD_MS = 5000;

export interface ArrivalLine {
  seq: number;
  text: string;
}

/** The log's lines after `add` arrive: appended in order, never overwriting one not yet said, at most ARRIVAL_QUEUE_MAX. */
export function queueArrivals(lines: readonly ArrivalLine[], add: readonly ArrivalLine[]): ArrivalLine[] {
  return [...lines, ...add].slice(-ARRIVAL_QUEUE_MAX);
}

/**
 * The open thread's announcements (CH-7601): each message someone else sent, once, for the thread's polite log, which is
 * mounted with the thread and starts empty. The scroller itself is not live, so opening a thread (its skeleton giving way
 * to the messages) or switching conversations reads nothing aloud. MSG-7 (owner pick, 3 Dec 2026): arrivals queue rather
 * than overwrite. Each is a line of its own appended to the log, so two that land within a second are both said, in order;
 * a line leaves the log a few seconds later, quietly (the log announces additions only). `seq` is unique per arrival, so
 * two with the same words are each said.
 */
export function useArrivalAnnouncement(api: Pick<ChMessagesApi, 'msgs' | 'msgsLoading' | 'directory' | 'members'>, conv: Pick<ChConv, 'id' | 'group' | 'title'>): ArrivalLine[] {
  const [lines, setLines] = useState<ArrivalLine[]>([]);
  const seen = useRef<ArrivalSeen | null>(null);
  const seq = useRef(0);
  const { msgs, msgsLoading } = api;
  useEffect(() => {
    const ms = arrivalsToAnnounce(seen.current, conv.id, msgs, msgsLoading);
    seen.current = nextSeen(seen.current, conv.id, msgs, msgsLoading);
    if (ms.length) setLines((l) => queueArrivals(l, ms.map((m) => ({ seq: ++seq.current, text: arrivalWords(api, conv, m) }))));
    // `api` and `conv` are read only for the words of a message that just arrived; the list and the conversation drive it.
  }, [msgs, msgsLoading, conv.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The oldest line leaves once the log has been quiet for a while; a new arrival restarts the wait.
  useEffect(() => {
    if (!lines.length) return;
    const t = window.setTimeout(() => setLines((l) => l.slice(1)), ARRIVAL_HOLD_MS);
    return () => window.clearTimeout(t);
  }, [lines]);
  return lines;
}
