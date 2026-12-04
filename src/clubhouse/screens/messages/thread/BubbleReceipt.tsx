'use client';

import type { ChMessagesApi } from '../api/types';
import type { ChMsg } from '../model';
import { DmReceipt, SeenByPill } from '../seen-by';
import { useEffect, useRef } from 'react';
import { playReceiptFade, receiptDelayAfter } from '../motion/messages-beats';
import { takeSendStamp } from './send-stamps';
import { SendingLine } from './SendState';

/** Under a bubble: Not delivered, Waiting for signal or Sending…, the receipt on the carrier, and "Notified anyway". */
export function BubbleReceipt({
  api,
  m,
  group,
  carrier,
  onSeenBy,
  reduced,
}: {
  api: ChMessagesApi;
  m: ChMsg;
  group: boolean;
  carrier: boolean;
  onSeenBy?: (m: ChMsg, anchor: HTMLElement | null) => void;
  showTime?: boolean;
  reduced?: boolean;
}) {
  // MOT-SEND-8, 3.5: a receipt that arrives for a message you just sent crossfades in once the bubble has risen (late content).
  const rise = useRef<HTMLSpanElement | null>(null);
  const receipt = !group && carrier && m.mine && !m.failed && !m.pending && !m.waiting && !m.deleted && !m.poll;
  useEffect(() => {
    if (!receipt) return;
    const at = takeSendStamp(m.id);
    const pill = rise.current?.firstElementChild;
    if (at === null || !(pill instanceof HTMLElement)) return;
    playReceiptFade(pill, receiptDelayAfter(performance.now() - at), !!reduced);
  }, [receipt, m.id, reduced]);
  return (
    <>
      {m.failed ? (
        // MSG-3: the line under the bubble says what happened, as iPhone Messages does; the red mark beside the bubble
        // (FailedMark) and the bubble itself open Try again and Delete message. Still an alert (CH-7016, CH-7017).
        <span
          className="ch-ms-msg__fail"
          role="alert"
          data-ch-code={m.failed === "unknown" ? "CH-7017" : "CH-7016"}
        >
          {m.failed === "unknown" ? "Couldn’t confirm it sent" : "Not delivered"}
        </span>
      ) : m.waiting ? (
        // MSG-1: written with no signal, it waits on this device and sends itself when the signal returns.
        <span className="ch-ms-msg__state" data-ch-send-state="waiting">
          Waiting for signal · sends when you’re back
        </span>
      ) : m.mine && m.pending && !m.poll ? (
        // MSG-3: a send the server hasn't confirmed after a second says so; the receipt takes its place when it lands.
        <SendingLine reduced={reduced} />
      ) : (
        // The lane: times live behind the drag (S-MSG.times); only your latest message keeps its receipt, as a pill (S-MSG.seen).
        group ? (
          carrier && m.mine && (
            <span className="ch-ms-seen-slot">
              <SeenByPill api={api} m={m} onOpen={onSeenBy ? (el) => onSeenBy(m, el) : undefined} />
            </span>
          )
        ) : carrier && m.mine && (
          // `display: contents`: the wrapper only finds the pill; it takes no box of its own.
          <span ref={rise} style={{ display: "contents" }}>
            <DmReceipt api={api} m={m} />
          </span>
        )
      )}
      {/* P-10: "Notified anyway", once a push really went out. A 1:1 shows it to both sides; in a group only a coach sees it (a teammate
          reading it would learn who was in class). */}
      {m.notifiedAnyway && !m.failed && (!group || api.viewer.role === "coach") && (
        <span className="ch-ms-msg__na" data-ch-code="CH-7271">
          Notified anyway
        </span>
      )}
    </>
  );
}
