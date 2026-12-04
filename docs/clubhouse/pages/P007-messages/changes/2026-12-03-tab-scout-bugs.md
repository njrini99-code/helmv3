# P007 — Changelog

## 2026-12-03 — Messages bugs from the tab scout

```text
Design package: none (bug fixes from the Messages tab scout)
PR/commit: agent/messages-bugs
Contract IDs: CH-1903, CH-7004, CH-7005, CH-7016, CH-7601, CH-7604 (no new codes)
Actions: none
Data impact: none (an offline send no longer makes a request; no new read or write)
Held items: MSG-1 (an outbox or automatic resend) stays the owner's decision
```

### Changed

- `src/hooks/golf/use-golf-messages.ts`, `api/use-thread-api.ts`: a text send
  made offline no longer goes to the wire. The hook keeps it in the thread as
  Not delivered (`refused`, Try again / Discard) without a request, and the send
  runs through `attempt()` like every other change, so the one message is the
  shared offline notice (CH-1903). Before, it failed as a transport error and
  read "Couldn’t confirm this message sent" over a CH-7005 toast. Online sends
  keep the CH-7004 / CH-7005 split (audit A-06).
- `api/use-thread-api.ts`, `thread/BubbleReceipt.tsx`: "Sending again" is toasted
  by `retry` once `attempt()` lets the retry go. Toasted on the tap, it also
  showed offline, ahead of CH-1903.
- `styles/messages-thread.css`: Try again and Discard keep their size and each
  take a 44 px tall hit area; sideways each reaches half the 6 px gap, so they
  never overlap.
- `thread/ThreadScroller.tsx`, `thread/use-arrival-announcement.ts`: the
  scroller is no longer a live region, so opening a thread or switching
  conversations reads nothing aloud. A polite log (`role="log"`) after the list says only a
  message someone else sends while the thread is open ("Eli Brandt: Bus at 6"),
  once (CH-7601).
- `thread/PhoneThread.tsx`: removed the message-actions `Modal` fixed at
  `open={false}` and the `EditMessageModal` fixed at `message={null}`; the hold
  menu and the composer's edit carry both. CTL-P007-138 to 142 are tombstoned.
- `memory/features/team-communications.md`, `MessagesScreen.tsx`,
  `api/types.ts`: the redesign is always on (the root always carries
  `data-ch-ms-v2`); the doc no longer says the flag is off or that the pins
  migration is held (`HELD.md` records it applied).

### Why

- One failed state and one message per failure; a screen reader user is not read
  a whole thread on open; touch targets meet the Clubhouse 44 px rule.

### Tests

- `src/hooks/golf/__tests__/use-golf-messages.offline-send.test.tsx`
- `src/clubhouse/screens/messages/api/__tests__/use-thread-api-send.test.ts`
- `src/clubhouse/screens/messages/thread/__tests__/arrival-announcement.test.tsx`
- `src/clubhouse/screens/messages/__tests__/fail-pill-hit-area.test.ts`
- `src/clubhouse/screens/messages/thread/__tests__/phone-thread-dead-modals.test.ts`
- `src/clubhouse/screens/messages/__tests__/redesign-always-on-doc.test.ts`
- `src/clubhouse/__tests__/messages.test.tsx` (offline send; offline Try again)
