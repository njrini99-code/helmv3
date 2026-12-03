# Changelog

## 2026-12-01 — New plan and the block sheets, redesigned (RULES R1 to R8)

```text
Design package: owner, 1 Dec 2026 ("the popups and components are trash and the logic of creation is not great");
  practice audit RULES.md R1 to R8 (~/helm-audit-runs/2026-12-01-practice-audit/RULES.md)
PR/commit: agent/practice-create-redesign
Contract IDs: CH-13395 (New plan), CH-13895 (block sheet), CH-13582 (split), CH-13581 (block delete Undo),
  CH-13082 (delete draft), CH-17106 (runs past the end, now also said before Create); no new codes
Actions: new createPracticePlan (src/app/golf/actions/practice-create.ts)
Data impact: none (no schema change); a failed create no longer leaves an empty practice on the calendar
Held items: none
```

### Changed

- New plan is one sheet, two taps from Practice to an open builder. The practice is one line with Change: the next
  practice with no plan (R1); "A new practice" sits behind Change, on the next weekday.
- Start from, in the rules' order (R3): Repeat a recent plan (the last on the same weekday, else the last), a team
  template, Ask CoachHelm, a GolfHelm starter (the one nearest the practice's length), Blank. It opens on Repeat when
  the team has a past plan, else on CoachHelm.
- Length follows the source (R4). A new practice ends at its start plus the source's length, rounded to 5 minutes. On a
  practice already on the calendar, a longer plan says "This plan is 3 h 15; the practice is 2 h 30" before Create,
  with "Extend the practice to 5:15" (the Calendar's update, which tells attendees) or "Fit it later" (the default).
- Create is one server call, `createPracticePlan` (R2): the practice is made with nobody on it, the plan is saved on
  it, and only then is the roster put on it. A plan that fails removes the practice it made. A repeat of a create
  whose reply was lost (the same request id) answers with what it made.
- The plan is titled from its source (R5): the template's, starter's or copied plan's name; "Practice · Putting,
  Approach" for CoachHelm; "Practice" for Blank. The calendar event stays "Practice".
- A source is put on today's roster (R6): a player who left is dropped from players, groups, own-work lines and
  pairings. A copy keeps own-work lines for players still on the team (it used to clear them all); pairings stay behind.
- Groups always cover stations (R7): a template, starter or copy whose groups are empty or stale is filled from the
  team's saved groups when two or more split the team without overlap and fit the rotation, else the roster is
  dealt evenly (by last name) into as many groups as the widest rotation has stations. Every starter's groups now
  match its stations; Class-day 75 had a third group that never rotated.
- The block sheet holds a draft (owner: "Cancel on the block sheet still saves"). Done puts it in the plan; Cancel,
  the swipe and the scrim leave the plan as it was, asking first when something changed. A new block is in the plan
  only after Add, on a phone and on a desk.
- Adding a block: the five kinds sit in a row where the next block goes; no popover over the plan. The blank plan is a
  light card ("Start with a warm-up", the kinds, and CoachHelm as the quiet other way); the dark "Start Wednesday from
  your team's data" panel is gone on the phone.
- A plan's first Team block is a 15-minute Warm-up; a later one starts unnamed and Add waits for a name ("Team block"
  told a player nothing). Course starts as "Holes 1 to 6", and its name follows its holes until the coach writes one.
  A new block fits what is left of the practice.
- A Stations block in a plan with no groups offers "Split into N groups" in its sheet (R7).
- A block's own problems show on its card; a drill the bank no longer has shows "Archived drill: restore or replace"
  (R8).
- Suggestions: Keep all is the one primary; each row's Keep and Skip are quiet. "Routine. No claim." is gone: a
  routine block says what it is.
- Delete block and Delete draft are red. Delete draft moved from beside Publish to the end of Review.
- Durations read one way everywhere ("1 h 10", "20 min"): turns, move time, the drill bank, Swap, the drill-runs warning.
- CoachHelm's card no longer claims to read class times (nothing reads them).
