# P015 — Changelog

## 2026-12-03 — A code or approval that could not be checked says so

```text
Design package: none (the sign-in room's existing failed pattern, as CH-15290)
PR/commit: claude/ch-placeholders-screen-reads
Contract IDs: CH-15291 (new), CH-15292 (new), CH-15935, CH-15960; CTL-P015-091 (new), CTL-P015-002
Actions: none
Data impact: none
Held items: none
```

### Changed

- `/golf/join/[code]`: a team code lookup that fails is logged (`golf.join.lookup`) and draws "We couldn’t check that
  code" + "Your code may be fine. Nothing was joined. Try again in a moment." with Try again, which re-runs the page's
  read (CH-15291, `JoinUnchecked` from `ClubhouseJoinUncheckedRoute`). "That code doesn’t match a team" (CH-15935) is
  now only for a lookup that answered with no team, or a code too short to be one.
- The same page reads the session check's error: no session is signed out as before; an auth server that could not be
  reached is logged and draws CH-15291 instead of sending a signed-in player to sign up; a session the auth server ruled
  invalid is signed out and logged (`golf.join.auth`).
- `/golf/coach/pending`: a failed coach read or approval (staff row) read draws "We couldn’t check your approval" +
  "Nothing was changed. Try again in a moment." with Try again (CH-15292, `CoachPending failed`), never "Waiting for
  approval" and never the redirect away. The key is the same element as Check again (CTL-P015-002) and the page still
  looks again by itself once a minute. Sign out stays.

### Why

- Placeholders audit 2026-12-03 #8 and #30: a failed lookup read as a wrong code, and a failed approval read told an
  approved coach to keep waiting.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests (`auth-join.test.tsx` › CH-15291,
  `auth-demo-pending.test.tsx` › CH-15292, the join and pending page tests).
