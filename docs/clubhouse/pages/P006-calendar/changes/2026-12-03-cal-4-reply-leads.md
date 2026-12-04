# P006 — Changelog

## 2026-12-03 — Calendar: a player's reply leads the event sheet and says when replies close (CAL-4 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-4 option A, owner pick
PR/commit:      agent/calendar-picks
Contract IDs:   60807 (meaning)
Actions:        none (respondToEvent unchanged)
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/model.ts`: `replyClosesAt` is the instant the server stops taking a reply, the earlier of the
  lock at the start (an all-day event a day after its stored midnight) and the coach's `rsvp_deadline`, the same rule
  as `replyLock`; `replyCloseLine` says it in words in the team's zone and the device's clock: "Reply by today, 12:00 PM",
  "Replies close when it starts, 3:30 PM", "You can change it until 12:00 PM today", and once locked "Replies closed
  today at 12:00 PM." or "Replies closed when it started, today at 3:30 PM.". No countdown.
- `screens/calendar/inspector.tsx`: `PlayerReply` says it in its heading line (champagne while the reply is owed: a due
  date); `EventDetail` puts the reply first, above what changed and the facts, when it is owed as the sheet opens, and
  under the facts once answered. The place is decided as the sheet opens, so the re-read after a tap never moves the
  control under the player's finger. `InspCtx` carries the team's zone (`timezone`).
- `styles/calendar.css`: the reply's heading line wraps under "Your reply" at the largest text sizes.

### Why

- rsvp_deadline was loaded and enforced but never shown, and the reply sat under the facts and the notes, below the
  fold on a phone with long notes. The optimistic choice and its revert (CH-6010) are unchanged.

### Verification

- `screens/calendar/__tests__/reply-leads.test.tsx` (the words, DST-free and 24-hour; the order in the sheet, owed and
  answered; a started event's lock). Updated copy in `calendar.test.tsx` and `calendar-parity.test.tsx`.
- Screenshots: none taken (code-only session, no dev server or browser).
