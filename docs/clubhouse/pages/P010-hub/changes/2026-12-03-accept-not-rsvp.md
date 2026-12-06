# P010 — Changelog

## 2026-12-03 — Hub: accept, not RSVP (owner change)

```text
Design package: none (owner, 3 Dec 2026: "RSVP for an event isn't important, just put accept or acknowledge.")
PR/commit:      agent/hub-accept (matches Calendar's, agent/calendar-picks, and Home's AcceptEvent, #2761)
Contract IDs:   100101, 100208, 100601, 100701, 100801, 100803, 100901, 101301, 101401, 101701,
                101801, 102001 (meanings); sections 08, 13, 17, 18 and 20 prose
Actions:        none (respondToEvent(id, 'accepted') as before)
Data impact:    none: no schema or migration change; the statuses are unchanged
Held items:     none
```

### Changed

- `parts.tsx` `ReplyChoices`: the Going / Maybe / Can't radio group is one **Accept** key (a row's
  secondary key, as Got it is, GAP-H-04), named "Accept {event}". It writes the existing
  `'accepted'` through TeamHub's optimistic write; in flight it reads "Accepting {event}…"
  (CH-10408), so nothing can be pressed twice; once taken it reads "Accepted"; a refusal brings
  Accept back with "Couldn't accept {event}" and Retry (CH-10001). Success has no toast: the key is
  the confirmation, as Home's AcceptEvent. An older Maybe or Can't can still be accepted. The L2 plate
  that slid between answers is gone, with its CSS (two raw shadows fewer; the elevation ratchet is
  lowered to match).
- The player's week says where they stand: "Accepted", "Not accepted yet" (warning ink), or an older
  "Maybe" / "Declined", plainly. The queue's kicker is "Accept · Thu 16".
- Coach counts, kept light: an event's figure is "N not accepted" (warning ink), or "All N accepted",
  over a meter of accepted against not accepted, with any older Maybe or Can't as one grey segment
  between; its words: "4 accepted · 1 not accepted · 1 answered before". No going / maybe / can't.
- The strip under the title: a coach's "3 not accepted", a player's "2 to accept". Waiting on's column
  and group are "To accept"; the phone row "2 to accept · 1 post · 3 tasks".

### Not changed

- Home (#2767 has its own nudge draft and counts), Calendar (its own PR), the data and the server.

### Verified

`npm run test:file` over the Hub tests (screens/hub/__tests__, hub*, wiring-p010-hub), the Home tests
that read the Hub's data, and elevation-tokens; `npx eslint` on the changed files. No browser or device
check (code-only session).
