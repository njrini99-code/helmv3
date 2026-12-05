# P016 — Changelog

## 2026-12-05 — The Events, Compare and History switch stays itself while the next view loads

```text
Design package: none (owner: tab and toggle transitions feel like "jumpiness in the shell", 5 Dec 2026)
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     a shared tournaments layout that keeps the view switch mounted
```

### Changed

- `parts.tsx`: `TourViewSwitch` takes `held` (inert, hidden from assistive tech). `TourLoading` draws it,
  held, in the head's actions slot (a phone: under the title, a desk: at the head's right) for Events,
  Compare and History, at the view the address names.
- `parts.tsx`: beside the held switch the loading head holds Add event's place (108 x 36 on a desk, full
  width 44 on a phone), so the right-aligned switch does not slide left when the button arrives. Link
  rounds (Events only, when there is something to link) is held when this device last showed it
  (`rememberTourLinks`, localStorage `ch-tour-links`, written by the loaded Events page); a first visit holds
  only Add event.
- `TournamentsLoading.tsx`, `TournamentsHome.tsx`, `Compare.tsx`: the 40/44 px grey bar that stood in
  for the switch under the head is gone. History keeps its bar: that one stands for the trend's lens
  control, which is a different control.
- `__tests__/loading-switch.test.tsx`: the three views draw the held switch with their own view
  selected, and the other views draw none.

- `LiveRound.tsx`: the round switch (R1, R2, R3) answers at once. It changes only the address's query, so
  the route shows no loading state while the next round is read, and the switch took its choice from the
  page's data, so a tap showed nothing until the server answered. It now keeps the tapped round and
  follows the page's round when the page lands (History's pattern).
- `__tests__/live-round-switch.test.tsx`: the tapped round is selected before the page answers.

### Why

- Each of the three views is its own route with the switch drawn inside the page, so a tap replaced the
  control just used with a grey bar and brought it back when the page landed.

### Verification

- `npm run test:file` on `screens/practice` and `screens/tournaments`: 737 pass. `tsgo --noEmit`: clean.
- Not seen on a screen (owner's code-only rule this session).
