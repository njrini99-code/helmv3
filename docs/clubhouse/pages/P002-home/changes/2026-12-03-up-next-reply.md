# P002 — Changelog

## 2026-12-03 — Reply to Up next from Home (NA-7)

```text
Design package: native-feel pick NA-7 (owner, 2026-12-03, option A)
PR/commit:      agent/native-picks
Contract IDs:   CH-10001 (reused: a failed reply), CTL-P002-077, CTL-P002-078 (new)
Actions:        respondToEvent (Team Hub's RSVP write, unchanged)
Data impact:    none (the same golf_event_attendance write as Team Hub)
Held items:     none
```

### Changed

- `screens/home/UpNextReply.tsx` (new) and `screens/home/UpNext.tsx`: while the
  player's own reply is due and it is an event (not a trip), Up next carries
  Going, Maybe and Can't. The answer shows at once, goes back to the last one
  the server took if refused (with the Hub's CH-10001 toast), and the page
  refreshes after a success. The card is then a box whose title link
  (CTL-P002-077) covers it, so no control sits inside a link. A coach's card,
  an answered event and a trip are the link card they were.
- `styles/home.css`: the reply row, a recessed on-dark well with a raised
  on-dark plate for the chosen answer (44pt keys), and the card's press.

### Why

- Owner pick NA-7. It is an owner exception to "Player Home stays as it
  shipped on 28 Oct 2026".

### Verification

- `screens/home/__tests__/up-next-reply.test.tsx`: the choices, the optimistic
  answer with the select tick and the refresh, the rollback and its toast, a
  change then a refused change, and the plain card where no reply is due. Not
  yet seen on an iPhone.
