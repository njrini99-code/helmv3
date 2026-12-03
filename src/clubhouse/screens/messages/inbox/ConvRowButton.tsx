'use client';

import type { ChMessagesApi } from '../api/types';
import { type ChConv, isUnread, railTime, firstName } from '../model';
import type { ContextMenuBind } from '../../../ui/ContextMenu';
import { Icon } from '../../../ui/Icon';
import { Flag, Users, BellOff, ListChecks } from 'lucide-react';
import { Avatar } from '../../../ui/Avatar';
import { convAvatarId, convAvatarName, convYear } from '../shared/conv-ui';
import { TypingMini, typingLabel } from './TypingMini';
import { titleHints } from './model';
import { personOf } from '../person-of';
import { PresenceRow } from '../../../ui/ListPresence';
import { FORMER_MEMBER } from '../../../lib/person-fallback';

export function ConvRowButton({ api, c, onOpen, bind, plain = false, 'data-ctl': ctl }: { api: ChMessagesApi; c: ChConv; onOpen: () => void; bind: ContextMenuBind; plain?: boolean; 'data-ctl'?: string }) {
  const row = {
    type: "button" as const,
    className: "ch-ms-row" + (c.channel ? " is-channel" : "") + (isUnread(c) ? " is-unread" : "") + (api.selectedId === c.id ? " is-sel" : ""),
    "aria-current": api.selectedId === c.id ? ("true" as const) : undefined,
    onClick: onOpen,
    ...bind,
  };
  const typers = api.typingByConv?.get(c.id);
  // Groups in the list that share this one's title say how they differ (inbox/model.ts).
  const hint = titleHints(api.convs ?? [],(id) => personOf(api, id)?.name).get(c.id);
  const body = (
    <>
      {c.group ? (
        <span className="ch-ms-grp">
          <Icon icon={c.channel ? Flag : Users} size={15} />
        </span>
      ) : (
        <Avatar name={convAvatarName(c)} id={convAvatarId(api, c)} size="lg" year={convYear(api, c)} />
      )}
      <span className="ch-ms-row__main">
        <span className="ch-ms-row__top">
          {/* The unread dot sits in the name's line, so a long name still ellipsizes after it (MSG-109, MSG-113). */}
          <b>
            {isUnread(c) && <i className="ch-msv-dot" aria-hidden="true" />}
            {c.title}
            {hint && <span className="ch-ms-row__hint"> · {hint}</span>}
          </b>
          {c.muted && <Icon icon={BellOff} size={13} className="ch-ms-row__mute" aria-label="Muted" />}
          <span className="ch-num">
            {railTime(c.lastAt, api.now, api.timeZone, api.clock)}
          </span>
        </span>
        <span className="ch-ms-row__bot">
          <span>
            {/* One inline child, so the phone's two-line clamp (a vertical -webkit-box, which blockifies each child)
                keeps the sender, the poll glyph and the text on one line (F-0052). */}
            {/* CH-7219: a last message that didn't load is a neutral line, never "No messages yet". */}
            <span className="ch-ms-row__prev" data-ch-code={!typers?.length && !c.lastText && c.lastFailed ? 'CH-7219' : undefined}>
              {typers?.length ? (
                <TypingMini label={typingLabel(api, typers)} />
              ) : c.lastText ? (
                <>
                  {c.lastSenderId &&
                    (c.group ||
                      c.lastSenderId === api.viewer.userId) && (
                      <em>
                        {c.lastSenderId === api.viewer.userId
                          ? "You"
                          : firstName(
                              personOf(api, c.lastSenderId)
                                ?.name ?? FORMER_MEMBER,
                            )}
                        :{" "}
                      </em>
                    )}
                  {/* D25: a poll reads as its glyph and question, not "Poll: …". */}
                  {c.lastIsPoll ? (
                    <>
                      <Icon icon={ListChecks} size={13} className="ch-ms-row__poll" />
                      {c.lastText.replace(/^Poll: /, "")}
                    </>
                  ) : c.lastText}
                </>
              ) : c.lastFailed ? "Last message didn’t load" : "No messages yet"}
            </span>
          </span>
          {(
            isUnread(c) ? <span className="ch-sr-only">{c.unread > 0 ? `${c.unread} unread` : "Marked unread"}</span> : null
          )}
        </span>
      </span>
    </>
  );
  // On the phone the swipe wrapper is the list's row (its arrivals and departures); the button sits inside it.
  if (plain) return <button data-ctl={ctl ?? 'CTL-P007-071'} {...row}>{body}</button>;
  return (
    // B7: the row itself arrives, leaves and moves (a conversation with a new message slides to the top of its day).
    <PresenceRow as="button" data-ctl={ctl} {...row}>
      {body}
    </PresenceRow>
  );
}
