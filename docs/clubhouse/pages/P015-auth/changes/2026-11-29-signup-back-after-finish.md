# Changelog

## 2026-11-29 — Sign up: Back from the dashboard leaves for the page before sign-up

```text
Design package: none (owner, 29 Nov: "fix back issue")
PR/commit: fix/signup-back-after-finish, on top of #2679
Contract IDs: none new
Actions: none
Data impact: none
Held items: none
```

### Changed

- Sign up's question entries come off the browser's history when sign-up is over, so Back from where it ends goes to
  the page before sign-up. #2679 gave every question its own entry (so the browser's Back steps one question), and those
  entries outlived the questions: the hand-off pushed the dashboard past them, so Back from the dashboard stepped through
  a fresh copy of sign-up for every question answered (about ten for a player) before it left (`flow.ts` `leave`).
- Create account: the questions before the account come off, and /golf/player (or the staff code's page, or /golf/coach)
  takes sign-up's place in the history instead of being pushed past it. The sign-up page sends a signed-in visitor on
  anyway, so Back could only bounce there (`Steps.tsx` `Account`).
- The hand-off to the dashboard, and to a next step on the member card, replaces the finished page instead of pushing
  past it (`Onboard.tsx` `finish`). So do "Enter a team code" and, after a request, "Back to sign in" (`Button` `replace`).
- A finished screen (the member card issued, the staff seat, the request sent, the coach's program) closes the questions
  behind it: their entries come off as it opens. The browser's Back on it used to step back to the last question, where
  a sent request or a saved profile could be sent again; it now leaves sign-up.
- After a reload part way through, only the entries pushed since the reload come off. Stepping onto an older one loads
  the page from before the reload again, so those are left as they are.

### Why

- Owner, 29 Nov: "And fix back issue", on the leftover from the front door audit (#2679): after sign-up, Back from the
  dashboard could step through several copies of the sign-up page.

### Verification

- `screens/onboard/__tests__/history-back.test.tsx`: the whole way from the home page through sign-up, Create account,
  /golf/player and the member card to the dashboard, Back from the dashboard lands on the home page; leaving takes the
  entries off; a finished screen (staff, a request) closes the questions and Back leaves; after a reload only the new
  entries come off. Each fails on the old code. `onboard.test.tsx` checks Create account and the next steps replace.
