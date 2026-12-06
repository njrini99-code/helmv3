# P017 — Changelog

## 2026-12-03 — Make-ups say when they didn't load

```text
Design package: none (placeholder audit, screen reads; item 34)
PR/commit: claude/ch-placeholders-screen-reads-b
Contract IDs: CH-17215, CH-17216 (new)
Actions: none
Data impact: none (no new read; a failed read is carried instead of dropped)
Held items: none
```

### Changed

- `data/practice-followup.ts`: `loadMyMakeups` answers null when its read fails
  (missing Practice tables are still none); `loadPlanFollowUp` carries a failed
  make-ups read as `makeupsError`. Both are logged as before.
- `MakeupCard.tsx`: on a player's Practice home, a failed read shows "Your
  make-ups didn’t load" under Make-ups with Try again (CH-17215). Before, the
  section was left off as if there were none.
- `PlanFollowUp.tsx`: on a coach's plan page, a failed read makes the button
  "Make-ups" and its sheet says "The make-ups from this plan didn’t load" with
  Try again (CH-17216). A new make-up can still be sent.

### Why

- A make-up a coach sent must never read as none because a read failed.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `practice-followup.test` › CH-17215, CH-17216 (the notices, Try again, and the
  true empty cases), and the loaders over the Supabase fake (a failed read, an
  empty one, and missing tables).
