# P002 — Changelog

## 2026-12-03 — Accept Up next from Home (NA-7)

```text
Design package: native-feel pick NA-7 (owner, 2026-12-03, option A; narrowed the same day: "just put accept or acknowledge")
PR/commit:      agent/native-picks
Contract IDs:   CH-10001 (reused: a refused accept), CTL-P002-077, CTL-P002-078 (new)
Actions:        respondToEvent(eventId, 'accepted') (Team Hub's write, unchanged)
Data impact:    none (the same golf_event_attendance write as Team Hub; no schema change)
Held items:     none
```

### Changed

- `screens/home/UpNextAccept.tsx` (new, `AcceptEvent`) and `screens/home/UpNext.tsx`:
  while the player's own answer is due and it is an event (not a trip), Up
  next carries one Accept key (CTL-P002-078). It reads Accepted at once,
  goes back to Accept if the server refuses ("Couldn't accept …", CH-10001),
  and the page refreshes after a success. No other answers and no deadline.
  The card is then a box whose title link (CTL-P002-077) covers it, so no
  control sits inside a link. A coach's card, an answered event and a trip are
  the link card they were. `AcceptEvent` is small so other cards can carry it.
- `styles/home.css`: the Accept key, a raised on-dark control 44pt tall, and
  Accepted in quiet ink with a tick; the card's press.

### Why

- Owner pick NA-7, then the owner: "RSVP for an event isn't important, just
  put accept or acknowledge." An owner exception to "Player Home stays as it
  shipped on 28 Oct 2026".

### Verification

- `screens/home/__tests__/up-next-accept.test.tsx`: one key and no other
  answers, Accepted at once with the select tick and the refresh, the rollback
  and its toast, the live write is `respondToEvent(id, 'accepted')`, and the
  plain card where nothing is due. Not yet seen on an iPhone.
