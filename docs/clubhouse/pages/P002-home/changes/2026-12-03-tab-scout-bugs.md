# P002 — Changelog

## 2026-12-03 — Home: the Up next line past its start, partial cards, the pager, Message team's haptic

```text
Design package: none (Home tab scout, 3 Dec 2026, BUGS.md)
PR/commit:      agent/home-cal-bugs
Contract IDs:   20301 (wording), 20403 (CH-2303, wording), 21703 (code brought to the contract); section 03 prose corrected
Actions:        none
Data impact:    none (ChLatestRound gains an optional holesRecorded)
Held items:     none
```

### Changed

- `screens/home/event-links.ts` (`whenLabel`): an event that has ended on a page left open
  reads "Today · 3:30 PM", not "In 1 min"; with no end time saved it is Happening now for an
  hour from its start, as Calendar draws it (`data/calendar.ts`); a countdown on the hour
  reads "In 2 h", not "In 2 h 0 min", and so does a trip's "Leaves in 3 h".
- `screens/home/HomeActions.tsx`: Message team on the phone no longer fires the light tap.
  21703 says it fires none (only primary buttons tap); New event keeps its tap (21702).
- `data/home.ts` (`latestWithHoles`) and `screens/home/latest-round-model.ts`: a round with 1
  to 17 holes scored hole by hole says "Hole-by-hole scores were recorded for 9 of 18 holes"
  instead of that they weren't recorded. The card still needs all 18. Applies to the desk card,
  the coach's and player's phone cards and the round sheet.
- `PlayerHomePhone.tsx`, `CoachLatest.tsx`, `LatestRound.tsx`: the latest round's pager and its
  "N of M" are clamped to the rounds there are, so a re-read that brings fewer (pull to refresh,
  the day's rollover) never shows "3 of 2" or no round.
- `CONTRACT.md` section 03: it said Home has no pull to refresh. The shell's pull to refresh
  (CH-1909, owner-approved 2026-10-08) runs on every phone page in the iPhone app, Home
  included, and that is the intended behaviour; the contract now says so. The code is unchanged.

### Why

- Home tab scout (2026-12-03), read from code and confirmed in code before each fix.

### Verification

- `screens/home/__tests__/when-label-ends.test.ts`, `latest-round-model.test.ts`,
  `home-actions-haptic.test.tsx`; `data/__tests__/latest-holes-recorded.test.ts`.
- Screenshots: none taken (code-only session, no dev server); behaviour covered by unit tests.
