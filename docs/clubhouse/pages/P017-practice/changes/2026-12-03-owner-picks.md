# Changelog

## 2026-12-03 — Practice: owner picks (PRAC-1 to PRAC-10, option A each)

```text
Design package: tab-p017-practice design options, option A of PRAC-1 to PRAC-10 (owner picks 3 Dec 2026)
PR/commit: agent/practice-picks (stacks on agent/practice-bugs, #2760)
Contract IDs: 170615 CH-17021 (new)
Actions: movePracticeStart (new, practice-schedule.ts, 'use server', withAdminObserved); savePracticePlan and
         publishPracticePlan called as before
Data impact: none (no migration). Move the start writes golf_events.start_time and end_time for one practice.
Held items: Insights' scored count on a plan row (PRAC-8) needs a per-plan read; see "Not changed"
```

### Added

- PRAC-1, On now. Inside Run's window Practice home's Up next is On now, from the live version: the block, minutes left, a bar,
  each group's stop, the Then line and one key, Open Run (plan page at `#run`). Before the start it counts down; after the plan it
  is Up next again. `OnNowCard.tsx`, `readLiveBody` in `practice-home.ts`.
- PRAC-2, Running late. Run's Shift is Move the rest while practice is live and Move the start before it, in one sheet
  (`RunningLate.tsx`, `run-late.ts`): a step, the times before and after, the new end, an amber overrun note and Tell players
  (off). Move the start is `movePracticeStart`: before the start only, 5 to 15 minutes, stale-checked, tells players only when
  asked (CH-17021). This closes the item the tab-scout change held.
- PRAC-3, the team's own hours limit. Insights' Hours tab reads each week against Calendar's `limitsFor` on the team's saved
  settings: "of 8 h", the rule, days off so far and an amber over line. No settings: NCAA Division I in season, said in words with a
  link to Calendar › Practice hours. The flat 20 h (`HOURS_CAP_MIN`) is gone.
- PRAC-4, the screen stays on. Run holds a screen wake lock while practice is live and says so.
- PRAC-5, scores kept with no signal. A score saved offline is kept on the phone per user and plan, marked on its chip, and sent
  when the signal returns; cleared on send and on sign-out.
- PRAC-6, a player's stop on now. During practice the player's card leads with the stop on now (until when, minutes left, the
  drill large, a bar), then the next stops; their own work for the plan sits on the card.
- PRAC-7, the lead key. Up next leads with the step the plan waits for (Review and publish, Publish edits, Build plan, Open plan),
  filled on phone and desk; Review keys go to the builder's Review.
- PRAC-8, a row's follow-up. Coach rows say "Seen by N of M" on coming published plans, own work and open make-ups on the newest 20
  past ones; unread counts are left off.
- PRAC-9, moved times roll. After a move, changed Up next times roll their digits and "Ends" takes the linen wash (DigitRoll's
  named figures now include them, owner 3 Dec 2026). Reduce Motion crossfades; Animations off is instant.
- PRAC-10, Run on a narrow card. Each group's stop reads as one sentence to a screen reader, and as one line when the card is
  narrow (a container query on the card).

### Changed

- Control ids CTL-P017-035 to 038 now name Move the rest, Move the start, and the sheet's Cancel and key. New ids 170 to 173: Set
  your division and season, Open Run, Review and publish, Publish edits.
- The landing's one-primary test pins PRAC-7: a desk shows New plan and the lead key filled; a phone shows the lead only.

### Not changed

- The scored count on a past plan's row (PRAC-8 "6 of 8 scored"). Default taken: left off until a per-plan scored read exists
  (W11's `doneWords` reads one plan at a time).
- No screenshots: this work was built without a browser (no dev server on this machine). The motion and layout are pinned by
  tests only; a Safari pass is still owed.
