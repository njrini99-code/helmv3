# P007 — Changelog

## 2026-12-03 — Messages owner picks (MSG-1–3, 5–9)

```text
Design package: /Users/ricknini/helm-audit-runs/2026-12-03-design-options/tab-p007-messages.json (option A of each pick)
PR/commit: agent/messages-picks (stacks on agent/messages-bugs, #2763)
Contract IDs: 70103, 70104, 70702, 71302, 71403, 71502, 71807, 71808, 72002 (new, no codes); 10703, 71301, 71401 (meaning); CH-7016, CH-7017 (copy)
Actions: none
Data impact: the badge read selects notification_level and muted_until (existing columns); the outbox is device storage only
Held items: MSG-5's held-notification line (needs class-hold migration 20261025070200, not applied); MSG-4 not picked
```

### Changed

- MSG-1 (changes 10703 for message text). `src/lib/golf/message-outbox.ts`
  (new), `src/hooks/golf/use-golf-messages.ts`, `api/use-thread-api.ts`,
  `thread/Composer.tsx`, `src/lib/golf/client-resource-cache.ts`:
  - A text written offline waits in the thread as "Waiting for signal · sends
    when you’re back". It sends itself when the signal returns, oldest first and
    before any new send, each under the id it was written with, so it is never
    posted twice. It sends no toast and fires no haptic.
  - The outbox is per user and conversation in localStorage, so it survives a
    reload, and every sign-out empties it.
  - A send that fails on the wire stays waiting: resending its id is safe,
    because the action answers a duplicate as success before any fan-out.
    Nothing overtakes it, and a new send joins the queue. The drain tries
    again after 2, 5, 15 and 30 s, and on every reconnect or return to the
    front. Only a refusal becomes Not delivered.
  - Where storage refuses the write, the old Not delivered (CH-1903) path
    stands.
- MSG-3 (`thread/SendState.tsx` (new), `thread/BubbleReceipt.tsx`,
  `thread/Bubble.tsx`, `styles/messages-thread.css`):
  - "Sending…" shows after a second unconfirmed, faded in over the quick beat.
  - A failed send says "Not delivered" or "Couldn’t confirm it sent" under the
    bubble, in the error red. A red 44 px mark beside it, or the bubble itself,
    opens a menu: Try again and Delete message, with Check the thread first
    when the send is unconfirmed.
  - A waiting message has Send now and Delete message, with a keyboard and
    VoiceOver key.
  - The "Sending again" toast is gone.
  - CTL-P007-122 and 123 (Try again, Discard) are tombstoned. 155 and 156 are
    the new keys.
- MSG-5 (`seen-by.tsx`): the receipt says "Sent", never "Delivered".
- MSG-6 (`src/lib/golf/unread-message-count.ts`, `use-row-mutes.ts`,
  `inbox/ConvRowButton.tsx`, `styles/messages-inbox.css`): a conversation muted
  now is off both badges, by the fan-out's rule, and its unread dot is hollow.
- MSG-7:
  - `inbox/model.ts` and `ConvRowButton.tsx`: each row carries one composed
    name (who, unread, new, sender and text, time, muted).
  - `thread/use-arrival-announcement.ts` and `ThreadScroller.tsx`: arrivals are
    appended to the log, up to three at a time, so two within a second are both
    said.
- MSG-8 (`inbox/next-unread-key.ts` (new), `inbox/Rail.tsx`): on the desk,
  Option-Down opens the next unread conversation and Option-Up goes back. In
  the composer the keys are taken only when it is empty or the caret is at its
  end. Both keys are listed in the shortcuts sheet.
- MSG-9 (`inbox/model.ts`, `ConvRowButton.tsx`): a busy group or the channel
  leads its preview with "N new" (99+).
- MSG-2 (`inbox/AckCard.tsx` (new), `PhoneInboxV2.tsx`, `Rail.tsx`): a player's
  inbox leads with one champagne-ringed card for what waits on them, with
  Acknowledge and Open (CTL-P007-153, 154). It is gone once nothing waits. A
  coach never sees it.

### Why

- These are the owner's picks of 3 Dec 2026 (option A of each). In this
  package's wording, events are accepted or acknowledged, never "RSVP".

### Tests

- `src/hooks/golf/__tests__/use-golf-messages.offline-send.test.tsx`
- `src/lib/golf/__tests__/message-outbox.test.ts`
- `src/clubhouse/screens/messages/thread/__tests__/send-state.test.tsx`
- `src/clubhouse/screens/messages/inbox/__tests__/owner-picks.test.tsx`
- `src/clubhouse/screens/messages/thread/__tests__/arrival-announcement.test.tsx`
- `src/app/golf/actions/__tests__/messages-badge-hidden-conversations.test.ts`
- `src/clubhouse/screens/messages/overlays/__tests__/receipts.test.tsx`
- `src/clubhouse/screens/messages/api/__tests__/use-thread-api-send.test.ts`
- `src/clubhouse/screens/messages/__tests__/fail-pill-hit-area.test.ts`
- `src/hooks/golf/__tests__/use-golf-messages.failed-send.test.ts`
- `src/clubhouse/__tests__/messages.test.tsx`

### VERIFY

| Shot | Note |
| --- | --- |
