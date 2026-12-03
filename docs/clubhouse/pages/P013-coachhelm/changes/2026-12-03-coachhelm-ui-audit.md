# P013-coachhelm — Changelog

## 2026-12-03 — Charts redrawn; Chats rename and delete; fault, stop and note fixes

```text
Design package: none (audit 2026-12-02, decisions C2, C3, C5; findings 4, 6, 7, 8, 12)
PR/commit:      agent/coachhelm-fixes
Contract IDs:   CH-13926, CH-13927, CH-13928, CH-13929, CH-13940; CTL-P013-303, CTL-P013-304
Actions:        deleteCoachFact (Undo on a saved note); PATCH/DELETE /api/coachhelm/v3/chat/conversations/[id]
Data impact:    none (the routes are the logic worker's; this page calls them)
Held items:     none
```

### Changed

- Charts (studio): every bar is on one fitted axis with zero marked, gains right and
  losses left, no track behind it; under five attempts a bar is hollow and says
  "too few to read". A ranking's bar drops under the name in a narrow column. The
  trend draws the mean as an unlabelled dashed line, reads a round under the finger
  or arrow keys (`role="slider"`, CTL-P013-304), and says so with one round instead
  of drawing a dot. The hole strip rings each figure as a scorecard does; the miss
  pattern names every count; strokes-gained rows put the total last.
- Chats: each row shows its whole name (two lines, then clamped) and an Options
  key (CTL-P013-303) with Rename and Delete. Rename edits in place; Delete takes
  the row away at once with "Chat deleted" and Undo (CH-13928); refusals say so
  (CH-13926, CH-13927, CH-13929). A player's list has no Options key.
- Turn notice (C3): the sentence keeps the turn's full width and its key sits under
  it. Try again shows only when the server says a retry helps; "Nothing was
  changed." is said once.
- A chat reopened on a turn that was cut off offers Try again on it, which asks
  the question again (finding 4).
- A note CoachHelm saves draws "Saved a note: …" with Undo, which removes it
  (C5; CH-13940 when the removal fails).
- 44pt targets (finding 6): the composer's +, @ and send keys and the phone's
  Team and Ask switch reach 44 through an `::after`, without changing how they look.
- The phone Chats drawer is `aria-modal` and named by its title (finding 7). A long
  chat name now wraps to a second line in the row instead of being cut through.
- A player's new chat has no Players chip, and its @ key reads "Mention a stat"
  (finding 8).
- Try again after a remount (S5): the hook's `retry()` takes the stored thread's last
  question (under its stored `client_turn_id` when the thread carries one) and
  replaces the cut-off answer.
- Earlier messages (R8, CH-13947): a key at the top of a long chat reads the page
  before the oldest shown; it shows once the loader sets `thread.earlier`.
- Preview fixtures: the `fault` error is the C3 wire shape (the approved sentence,
  `action: 'none'`).
- Review of #2723: after Rename, focus is on that row's Options; after Delete, on the
  next chat (the one before at the end), or the search, or New chat when none is left.
  The chat that is answering has Delete dimmed with "Stop the answer first.". The phone
  drawer's panel no longer repeats the dialog's name. A ranking is a 0 to 100 rate only
  when its measures are a share counted over a denominator, inside 0 to 100 (`isRate`),
  never because its figures end in "%": a percent change draws on a fitted axis.
- Broader pass (WebKit, 390 and 1440): Standing's "Where strokes go" (player and coach),
  Your week's "Where the strokes go" and the team board's track record lose the track
  behind their bars; the zero is a dashed rule and fills are square. Standing's bars are
  hollow, and the head says so, while the page stands on fewer than 5 rounds. Your
  week's figure column holds 48px so every row's zero lines up. A track record level
  with no bar is a dash only (it drew an empty pill with the dash spilling under it).
- S8 failed states: the board's partial notice names verdicts and answers that did not
  load; the coach's All reads says the dismissed reads did not load (CH-13948) instead of
  "No reads yet"; a roster row whose reads did not load says so; one read says when its
  trend cache or hole scores did not load (CH-13949, once the view carries
  `failed.extras`).

### Why

Owner audit, 2 Dec 2026: the charts read as generic and several Ask controls
were missing, small or misleading.
