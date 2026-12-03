# P006-calendar — Changelog

## 2026-12-03 — Classes lie under the team's events in the desk week

```text
Design package: prod audit 2026-11-15, P1-13 (CA-029); audit scope 2026-12-02, Calendar items
PR/commit: agent/calendar-classes-under-events
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- In the desk week, players' classes (one class or a class group) no longer take a lane beside the team's events. They
  lie under them at their own hours, and a team event over a class steps in by 8 px so the class's edge shows beside
  it, edged in the sheet's ivory. Team events still sit side by side among themselves, and busy time keeps its lane
  beside them, as A26 (19 Nov) has it.
- A class covered at its start keeps its block at its real hours; its title and who-lines start where it comes out from
  under the events over it, and stop above the next one.
- The Day view, with one wide column, keeps a class side by side with the event it overlaps (R-5). The phone calendar
  is unchanged.
- The Clubhouse preview has a `?state=dense` calendar: a full roster's week on Guilford's timetable, twelve players.

### Why

- With a full roster's classes in lanes, a team event beside two class blocks had a third of the day's column. On
  Guilford's week a qualifier read "Qualifyin…" and an individual meeting "Ind…". Classes are a player's own
  background, not the team's plan, and the overlap is already flagged on the event (findOverlaps).

### Verification

- `src/clubhouse/screens/calendar/__tests__/classes-under.test.tsx`: the two layers, where a covered class's words
  start, the peek box, every team event the column wide in a dense Guilford-like week and in the preview's dense week,
  busy time beside an event, the Day view unchanged, and no class lost in grouping.
- Before and after at 1440 (Chromium) and 402 (WebKit, iPhone 17 Pro) of `/clubhouse-preview/calendar?state=dense`
  are in the PR description.
