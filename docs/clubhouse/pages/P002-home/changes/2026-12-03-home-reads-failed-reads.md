# P002 — Changelog

## 2026-12-03 — Home says a read failed instead of drawing an empty or "new" state

```text
Design package: none (failed-read states on existing components: InlineNotice, RefreshNotice, EmptyState)
PR/commit: claude/ch-placeholders-home-reads
Contract IDs: 20407, 20409, 20412, 20418 (new), 20627 to 20631 (new), 20802
Actions: none
Data impact: none (reads only; no write, no migration)
Held items: the coach shell's own team read (dashboard layout) still treats a failed read as no team; see Why
```

### Changed

- Coach Home: a team lookup that fails throws to the route's error view with Try again (logged
  `clubhouse.route.coachTeam`), never the no-team page (CH-2307 is "none" only; 20802).
- Live cards: a live read that failed with nothing on screen says "Live rounds didn’t load" with Try again (CH-2222) in
  place of no card, on coach Home's Live now and the player's own card. Lanes already on screen stay, with "Can’t refresh
  right now" (CH-16604) on Live now, the own card and Teammates on the course. When this device still holds the player's
  round in progress (round entry's emergency copy: a round id, saved in the last 12 hours, not one waiting to be
  submitted), the own card says the live score didn't load and keeps Resume round (CH-2226). Read only after a failure,
  and loaded on demand, so Home's bundle doesn't carry round entry's storage.
- Live rounds (`useLiveRounds`, every live card): a refreshed server read that failed (`router.refresh`) is a failed read
  like a poll's. It keeps the lanes on screen and pauses the feed, even after a poll has answered; before, a card that
  had gone live took the failed read's empty lanes for "nobody on the course" and drew nothing.
- Player Home: "no round yet" (CH-2312) is decided from the rounds read itself (`hasRounds`, nines included), not the
  18-hole lists. A failed part (the week, what comes after it, the coach's asks, the schedule's recent changes) is never
  the first-run page, whose welcome would hide its notice. A player whose rounds are all nines gets the loaded Home, and Your latest round and the Scoring line say
  "No 18-hole rounds posted yet this season." (CH-2317).
- Phone Up next: nothing left this week and the trips or the events after the week didn't load is "Up next didn’t load"
  with Try again (CH-2223, `afterError`), never "No events scheduled" (CH-2309), coach and player alike.
- "Since you last looked": the schedule changes failing says so (CH-2224) instead of the section hiding, and this device's
  last look keeps the failed part's ids (`nextSeen`); with no last look yet, nothing is stored while a part has failed. A
  failed rounds read on the coach phone keeps its ids the same way.
- "From your coach": a hub read that failed says "What your coach is waiting on didn’t load" with Try again (CH-2225,
  `asksError`) in place of no row.
- Two or more failed parts are named once in the page notice (CH-1209); the phone adds "what’s up next" and "recent
  schedule changes", Player Home adds "what your coach is waiting on".

### Why

- Placeholder audit 2026-12-03 (home-reads items 1, 4, 6, 13, 19, 26): each of these drew the empty or welcome state when
  a read failed, so an outage read as "no team", "nobody on the course", "Welcome to the team", "No events scheduled",
  "nothing changed" or "nothing waiting". "Since you last looked" also stored the empty list a failed read gave, so the
  next visit showed old changes as new.
- Not fixed here: the dashboard layout's own team read (the shell's team name) still collapses a failure into no team. It
  is the shell's read, not Home's, and is left for its own change.
- Not caught: a round with no total is left out by the rounds read (SQL and `loadSeasonRounds`), so a player whose only
  rounds have no total still reads as new.

### Verification

- Unit tests: `home.test.tsx` (CH-2307 failure throws, CH-2223 and CH-1209 on the coach phone), `player-home.test.tsx`
  (CH-2317, CH-2312, CH-2223, CH-2225, the loader's `hasRounds` and `asksError`), `home-change-marks.test.tsx` (CH-2224,
  `nextSeen`), `home-week-trips.test.ts` (`afterError`), `home-live-now.test.tsx`, `own-live-card.test.tsx` (moved to
  `src/clubhouse/__tests__`, where the catalog gate reads tests) and `teammates-live-card.test.tsx` (CH-2222, CH-2226,
  CH-16604), `use-live-rounds.test.tsx` (a refreshed failed read).
- Screenshots: none taken (no local build); behavior covered by unit tests.
