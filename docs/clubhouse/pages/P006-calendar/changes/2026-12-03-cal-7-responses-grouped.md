# P006 — Changelog

## 2026-12-03 — Calendar: Responses list who hasn't answered first, with Nudge beside them (CAL-7 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-7 option A, owner pick
PR/commit:      agent/calendar-picks
Contract IDs:   section 08 prose (what a coach has)
Actions:        none (Nudge is a link to Messages, prefilled; nothing is sent from the Calendar)
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/peek.tsx`: `nudgeTargets` (the invited still to reply on an event that asks for replies, only those
  still on the team) and `nudgeLink` (the prefilled Messages link and its label, "Nudge 3" or "Nudge Cole") are one
  source for the peek's action and the panel's. The peek no longer offers to nudge a player who has left.
- `screens/calendar/inspector.tsx`: `InviteList` groups a coach's Responses as they act on them: No reply with Nudge at
  its head, then Maybe, Can't make it, Going, each with a small heading and its count ("No reply · 3"), names
  alphabetical inside each and a player who has left ("Former member") after the team's names. The four count tiles
  stay. An invite list without replies stays one alphabetical list. Hidden when replies didn't load (CH-6205, unchanged).
  PlayerPeek on each name stays.
- `styles/calendar.css`: `.ch-in__grp`, `.ch-in__grphead` (footnote role, tertiary ink).

### Why

- Twelve names A to Z with a badge each scattered the three without a reply among the Goings, and Nudge lived only in
  the event's peek, never where the coach reads the replies.

### Verification

- `screens/calendar/__tests__/responses-grouped.test.tsx` (the groups' order and counts, names inside each, Nudge at No
  reply's head for current players only, an invite list without replies).
- Screenshots: none taken (code-only session, no dev server or browser).
