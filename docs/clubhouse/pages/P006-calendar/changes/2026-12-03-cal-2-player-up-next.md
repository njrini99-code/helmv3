# P006 — Changelog

## 2026-12-03 — Calendar: a player's Calendar opens on Up next, replies owed first (CAL-2 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-2 option A, owner pick (amends D-22)
PR/commit:      agent/calendar-picks
Contract IDs:   60101 (meaning), 60102 (section 01 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/model.ts`: `homeView(role)`: a player's home view is the List (`agenda`), a coach's the week.
- `data/calendar.ts`: `viewFromAddress(role, { view, date, event })`: the role's home view only when the address names no
  view, date or event; otherwise `parseView` as before. `routes/calendar.tsx` uses it.
- `Calendar.tsx`: `buildUrl` writes `?view` for any view other than the role's home, so a player's Week or Day survives
  a reload (a coach's addresses are unchanged).
- `CalendarPhone.tsx`: `OwedReplies`, "Needs your reply" with its count at the head of a player's List: each owed
  event (`playerReplyNeeded`: their own, the server's locks, cancelled left out), soonest first, its time and place and
  when replies close (CAL-4's words), a tap opening it with the reply first. Hidden when replies didn't load.
- `styles/calendar.css`: `.ch-calm-owed`.
- Docs: D-22 amended in `docs/clubhouse/PROGRESS.md`; `docs/clubhouse/phone/calendar.md` gains "Owner amendments,
  2026-12-03" (CAL-1, CAL-2, CAL-9).

### Why

- A player's questions are "what's next" and "what do I owe". Day opened on today, which on most days is empty, and an
  owed reply showed only as a dot on the strip.

### Open

- The default is set by the server, which can't tell a phone from a desk, so a player on the desk also opens on the
  List (the brief's "a player's Calendar"). The route's loading skeleton reads only `?view`, so a player's first load
  draws the week's skeleton before the List.

### Verification

- `screens/calendar/__tests__/player-home.test.tsx` (home views; the address still wins; Needs your reply's rows, order,
  deadline words, its place above the coming days, a tap opening the reply first; hidden when none is owed or replies
  failed). `calendar-keyboard-focus.test.tsx` (a player's Week now writes `?view=week`) and `phone-list-counts.test.tsx`
  (the List row is found among two "Team dinner"s) updated.
- Screenshots: none taken (code-only session, no dev server or browser).
