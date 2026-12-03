# 2026-12-02 — Qualifiers audit: logic fixes, coach corrections, reopen squad, WD/DQ

```text
Design package: none (controls added inside the existing Manage selections page and board)
PR/commit: agent/qualifiers-fixes
Contract IDs: none new; rules in RULES.md (Q1-Q16)
Actions: reopenQualifierSelection, setQualifierEntryStatus, correctQualifierScore (new); confirmQualifierSelection gains allow_outstanding
Data impact: new tables golf_qualifier_score_corrections, golf_qualifier_entry_reasons; three functions
Held items: supabase/migrations/20261202090000_golf_qualifier_adjustments.sql (HOLD)
```

## Changed

- Ranking (Q3): during play, cards are compared like with like (to par and strokes a round). The "short card below"
  rule of owner decision 10 applies once the standings are final (qualifier completed, or selection closed). Tests that
  pinned the old mid-play order were updated on purpose.
- Rounds with no stored number fill free slots only (Q16); owed rounds respect best N (Q4); the CSV marks dropped
  rounds and lists players out of the field.
- Manage selections: confirm warns when rounds are owed ("Confirm anyway"); a confirmed squad shows "Reopen squad";
  "Corrections and withdrawals" lists WD/DQ with reasons and recent corrections, with "Adjust a player" (correct a
  round with a note, withdrew, disqualified, back in the field).
- Board (desktop and phone): players out of the field (Withdrew, Disqualified, Left team) are drawn below it with their
  rounds and no place. The qualifier shows the coach how many rounds came in since the squad was confirmed, and "View
  squad" replaces the hidden Manage selections link once confirmed.
- Server: the squad freezes at confirm; confirm flips the state before writing rows; notices throw on failed reads;
  status and details use the team check; status moves follow Q13; rules and exemptions lock once selection closes; the
  create email gives the real round count and the calendar day.

## Before the migration is applied

The board ranks exactly as before (no corrections, unnamed entrants left out), and "Corrections and withdrawals" says
the feature arrives with the next update.
