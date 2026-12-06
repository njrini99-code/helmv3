# P006 — Changelog

## 2026-12-03 — Calendar: accept, not RSVP (owner change)

```text
Design package: none (owner, 3 Dec 2026: "RSVP for an event isn't important, just put accept or acknowledge.")
PR/commit:      agent/calendar-picks (amends CAL-2, CAL-4, CAL-6, CAL-7, CAL-12 and CAL-1's wording)
Contract IDs:   60101, 60610, 60807, 60901, 61301 (meanings); sections 01, 04, 08 and 19 prose
Actions:        none (respondToEvent(id, 'accepted') as before)
Data impact:    none: no schema or migration change; the server's statuses (accepted, tentative,
                declined, pending) are unchanged
Held items:     none
```

### Changed

- The player's event sheet (`inspector.tsx`, `PlayerReply`): one action, **Accept**, which writes
  the existing `'accepted'` through `respondToEvent` and `lib/calendar/rsvp.ts`. Once accepted it reads
  "Accepted"; once the server locks it and it was not accepted, "Not accepted". No Going, Maybe or
  Can't make it, and no line about when replies close (CAL-4's deadline lines and `replyCloseLine`,
  `replyClosesAt` and `zonedWhen` in `model.ts` are gone). It still leads the sheet while owed.
  Optimistic as before: it shows Accepted at once and goes back to Accept if the write is refused or
  throws. Toasts: "Accepted · {title}" and "Couldn't accept {title}" (CH-6010); a lock reason is said
  as an accept ("It can't be accepted now. It has already started.").
- Badges and labels: the "Reply" badge on the phone Day and List rows and the desk List becomes
  "Accept"; hidden words ", needs your reply" become ", to accept"; the Summary heading for a player
  "To accept"; the phone line "2 events to accept".
- CAL-2: the List's head is a quiet "To accept N" label (footnote role, secondary ink) over the rows,
  each with an Accept badge, not a "Needs your reply" header, and no deadline line.
- CAL-12: a player's row shows "Accepted" in green; when the re-read confirms it, Accept crossfades to
  Accepted. An older Maybe or Can't make it shows no mark.
- Coach side, kept light: rows say "4 not accepted" (CAL-6); the Summary and phone line say
  "N not accepted this week"; Responses (CAL-7) is Not accepted with Nudge, then Accepted, with no
  going / maybe / can't breakdown. An older Maybe or Can't make it is listed last under "Answered
  before", plainly, its word on the row; the tiles are Accepted, Not accepted and, only when there is
  one, Answered before. The peek reads "3 of 6 accepted · not accepted: …", and Nudge's draft asks
  the player to accept.
- Editor: the switch is "Ask players to accept" (was Require RSVP); help "Invited players are notified
  and tap Accept."; the receipt row "Accept: Asked / Not asked"; the cancel copy "doesn't ask players
  to accept". First run: "accept when you ask them to".

### Not changed

- Home (Hub) keeps its own RSVP rows ("4 of 6 going", "no reply"), outside Calendar.
- The data: `golf_event_attendance.rsvp_status` and the action's enum are as they were, so a player's
  older Maybe or Can't make it still reads, and Fairway's drawer is untouched.

### Verified

`npm run test:file` over the Calendar tests, the screen tests and the CSS gates; `npx eslint` on the
changed files. No browser or device check (code-only session).
