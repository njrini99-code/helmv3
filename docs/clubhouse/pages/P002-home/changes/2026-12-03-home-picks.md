# P002 — Changelog

## 2026-12-03 — Home: owner picks HOME-2 to HOME-12

```text
Design package: tab-p002-home options (owner picks, 2026-12-03): HOME-2 B, HOME-3 A, HOME-4 A, HOME-6 A,
                HOME-7 B, HOME-8 A, HOME-9 A, HOME-10 A, HOME-11 B, HOME-12 A
PR/commit:      agent/home-picks (stacks on #2759; carries NA-7's Accept from #2761 and chipNames from #2760 verbatim)
Contract IDs:   20103, 20104, 20301, 20803, 20804, 20806 (meanings widened or reworded), 21804 / CH-2804 and 20403 / CH-2303 (catalog rows widened);
                CTL-P002-079 to CTL-P002-088 (new); CTL-P002-004 and CTL-P002-005 tombstoned (the coach card's
                Previous and Next round)
Actions:        none new. Existing observed server actions only: respondToEvent with the existing 'accepted'
                status (Accept, as NA-7 and Team Hub), acknowledgeAnnouncement (Got it, as Team Hub);
                ACT-P002-ACKNOWLEDGE-POST wires useAction('home.acknowledge') in P002's action contract
Data impact:    reads only, no schema change: the player's asks loader returns the asks themselves (titles of events, posts and tasks the counts already read),
                the queue reads event titles, a latest round names its missing holes
Held items:     none
```

### Changed

- Owner change, the same day: "RSVP for an event isn't important, just put
  accept or acknowledge." An event is accepted or not: Home no longer says
  "reply", "RSVP", "going", "maybe" or "can't" for one. The Next row and day
  card read "5 of 6 accepted · Eli hasn't accepted", the agenda "1 of 2
  accepted", Up next's badge "Accepted" or "To accept", the nudge's draft "You
  can accept it on the event in Calendar", and the since-chip "Accepted · Short-game
  block".
- HOME-2 (`screens/home/UpNextUnaccepted.tsx`, `UpNext.tsx`, `HomePhone.tsx`):
  on the coach's phone, while Up next still takes an answer and someone hasn't
  given one, the card ends "3 not accepted" (one player: "Eli hasn't accepted")
  with a Nudge that opens Messages prefilled (never sends). No breakdown, and
  the loader counts nothing new. The card is then a box with a stretched title
  link (NA-7's pattern), so the Nudge is never inside a link. The player's card
  is unchanged.
- HOME-3 (`screens/home/event-links.ts` `liveNext`, `use-day-rollover.ts`
  `useHomeNextEnded`, `HomePhone.tsx`, `PlayerHomePhone.tsx`): when Up next's
  event ends on an open page, the card moves on to the next timed event today
  through `ui/Swap`; with none left, one `router.refresh`. All-day events and
  trips keep their rules. Today's Now and past marks now use the same end
  (`eventEnd`: no end saved runs an hour, as `whenLabel` and Calendar do).
- HOME-4 (`use-day-rollover.ts`, `CoachHome.tsx`, `PlayerHome.tsx`): back in view
  after `HOME_STALE_AFTER_MS` (10 minutes) or more, the page reads itself again
  once, with no spinner. Never on a quick switch, offline or on a frozen clock;
  a sheet that is open stays open (`router.refresh` keeps client state). A
  five-second guard keeps the stale read, the day turn and an ended event from
  asking twice.
- HOME-6 (`screens/home/CoachAsks.tsx`, `data/player-home.ts`,
  `PlayerHomePhone.tsx`, `PlayerHome.tsx`): "From your coach" lists up to three
  of the player's own asks, each with its action: NA-7's Accept (`AcceptEvent`,
  reading Accepted at once), Got it, or Open (the task on Team Hub). Got it's
  row leaves at once and comes back if the write is refused or fails, with the
  Hub's toast; an accepted event's row leaves once the page reads it back. Rows
  leave through ListPresence. The counts row reads "2 to accept". "See all in Team Hub" when there
  are more. The event Up next already asks about is not listed twice. Nothing
  asked: no section; a failed read keeps CH-2225.
- HOME-7 (`screens/home/Brief.tsx`, `model.ts` `homeBrief`): the names in the
  coach's brief are green underlined buttons that open the player peek in a
  sheet, with Message, Player stats and CoachHelm.
- HOME-8 (`screens/home/CoachLatest.tsx`, `latest-round-model.ts`
  `moreThisWeek`): the coach's round pager is the players' faces (44pt each);
  the card ends "N more rounds this week · Team stats". The card exposes
  `data-ch-dir` for a sliding pager (MO-15). The coach card no longer shows a
  visible "1 of 3".
- HOME-9 (`CoachLatest.tsx`, `LatestRound.tsx`, `PlayerHomePhone.tsx`,
  `latest-round-model.ts` `roundSaid`): paging a round speaks, in one polite live
  region, the name (coach only), score, to par in words, course, the day in full
  and "Round 2 of 3". The visible counter no longer carries `aria-live`.
- HOME-10 (`CoachQueue.tsx`, `data/home-queue.ts`): the capsule says "5 not
  accepted · 3 events", or the one event's name, as visible text, and its link's
  name says the same.
- HOME-11 (`latest-round-model.ts` `noCardNote`, `data/home.ts`): a round with
  some holes recorded reads "16 of 18 holes recorded; holes 17 and 18 are
  missing. Open recap to see them." Holes are named up to four.
- HOME-12 (`model.ts`, `data/home.ts`, `Week.tsx`): two players with the same
  first name are told apart ("Sam M.") in the brief, the Next row and the Nudge,
  by `chipNames` (lib/names.ts).
- `styles/home.css`: the "not accepted" line, the queue capsule's second part, the faces,
  the brief's names and peek, and the asks list.

### Why

- Owner picks, 3 December 2026. HOME-6 is the owner's yes to Home's first writes
  on the permanent Player Home.

### Verification

- Tests next to the code: `up-next-unaccepted.test` (HOME-2, HOME-12),
  `up-next-moves-on.test` (HOME-3), `home-stale-return.test` (HOME-4),
  `coach-asks-list.test` and `player-asks.test` (HOME-6), `brief-names.test`
  (HOME-7, HOME-12), `latest-faces-and-queue.test` (HOME-8, HOME-9, HOME-10),
  `home-11-partial-card.test` and `latest-holes-recorded.test` (HOME-11),
  `up-next-accept.test` (NA-7's, verbatim); `home.test`, `home-coach-parity.test`,
  `home-day.test`, `player-home.test`, `logic.test`, `attendance-counts.test` and
  `home-consumer-truthfulness.test` updated for the new pager, labels and the
  accept wording.
- No screenshots were taken and nothing was seen in a browser, the Simulator or
  on an iPhone (this pass was code only). VERIFY has no new rows.
