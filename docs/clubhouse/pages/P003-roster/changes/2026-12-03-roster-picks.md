# P003 — Changelog

## 2026-12-03 — Roster: the owner's picks (ROS-1, 2, 4 to 10) and three bugs

```text
Design package: /Users/ricknini/helm-audit-runs/2026-12-03-design-options/tab-p003-roster.json (option A of each)
PR/commit:      agent/roster-picks
Contract IDs:   30190 to 30194, 30390, 31590, 31790 (new); 30804, 30805 (ROS-9); CH-3301, CH-3303, CH-3307,
                CH-3807, CH-3808, CH-3809 (catalog); §03 and §15 no longer wait on D-43
Actions:        none new: setPlayerAvailability, acceptJoinRequest, rejectJoinRequest (their server checks unchanged)
Data impact:    the player's roster reads golf_coaches.user_id (ROS-9); both loaders stamp renderedAt (ROS-7)
Held items:     ROS-3 (contact details) deferred by the owner pending a security review
```

### Changed

- ROS-1: the phone lists Can play, then Out (injured and away together, each with its word and since when), then
  Inactive. The team card counts "5 can play · 1 injured · 1 away · 2 waiting".
- ROS-2: a coach's phone row swipes right to Message and left to the two availability states the player is not in
  (`SwipeRow` with `full={false}`: it opens and stops, a pick is a tap). It yields to the edge swipe Back, vertical
  scroll and a pull already under way, and cancels a peek's hold. "Actions for <name>" (focusable, VoiceOver) and
  Player actions offer the same; a hint under the list says so once.
- ROS-4: a new team's roster with a code leads with it: Share invite link (or Copy invite link), Copy code, three
  steps, Email players instead. Phone and desk. `useInviteShare` is shared with Invite players.
- ROS-5: a join request reads "Freshman · Handicap 4.2" and "Asked 2 days ago"; one request is decided on the row.
- ROS-6: an injury marked `STALE_INJURY_DAYS` (21) days ago or more asks "Is <first> still injured?" in the phone
  profile's Availability and at the top of the desk's player panel (`StaleInjuryAsk`), and its since date turns amber.
- ROS-7: the phone says "Updated 4:52 PM" under the team; the shell's pull to refresh is held off while a roster
  write is in flight (`data-ch-pull-hold`).
- ROS-8: the desk's second column is Availability (a dash, Injured, Away, Inactive, with since when); the filter
  adds Out · N; the line under the name drops the word.
- ROS-9: a player's Coaches card has Message on each coach with an account id (phone and desk).
- ROS-10: CH-3307 reads "Teammates show here once they join with your team’s code. Your coach can share it with
  them."
- The phone skeleton's list title is Can play, as the page lands.

### Bugs fixed (BUGS.md)

- `RosterTeamCard.tsx:22`: the counts left away players out, and they sat in Active (`RosterPhoneCrh.tsx:115`).
- `Roster.tsx:812-817`: the desk's Status column mixed team status with availability (D-58).
- `TeamRosterPhoneCrh.tsx:63` (CH-3307): "Your coach adds players" was wrong.

### Why

- The owner picked option A of each Roster item on 3 Dec 2026; D-43 (pull to refresh) waited for this design.

### Verification

- `screens/roster/__tests__/roster-picks.test.tsx`, `team-roster-picks.test.tsx`, `roster-crh.test.tsx`;
  `__tests__/roster.test.tsx`, `roster-player.test.tsx`; `ui/__tests__/swipe-row-many.test.tsx`;
  `lib/__tests__/swipe-row-open.test.ts`; `shell/__tests__/pull-hold.test.tsx`.
- Screenshots: none taken (code-only session: no dev server or browser); behavior covered by unit tests.
