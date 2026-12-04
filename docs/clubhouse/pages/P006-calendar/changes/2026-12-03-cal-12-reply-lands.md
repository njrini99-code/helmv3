# P006 — Changelog

## 2026-12-03 — Calendar: a player's reply lands on the row they came from (CAL-12 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-12 option A, owner pick
PR/commit:      agent/calendar-picks
Contract IDs:   61901 (section 19 prose)
Actions:        none (respondToEvent and its toast and haptic, 60901, unchanged)
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/reply-landing.ts`: `myAnswer` (the player's own answer on an event that asks for replies, until it
  starts, past any deadline) and `useAnswerLandings` (the rows whose answer the re-read just changed, held 520 ms on a
  timer, never on first paint; only the viewer's own answers are passed, so other players' replies on the same read
  never land).
- `CalendarPhone.tsx` (DayPage): a player's row ends with their answer as its mark (Going green, Maybe and Can't make it
  neutral), after Reply, Cancelled, a change mark and Now; it is in the row's hidden words. When it lands, `AnswerMark`
  stacks the old badge (Reply, or the previous answer) over the new and crossfades them, and the row's `li` carries
  `data-ch-saved` for the hold.
- `styles/calendar.css`: `.ch-calm-ev__mine` stacks the two badges; the crossfade uses the kept `ch-in` and `ch-out`
  keyframes (styles/motion.css) on `--ch-dur-quick` and `--ch-ease-ios`. Opacity only: Reduce Motion keeps the fade;
  Animations off makes it instant.

### Why

- The amber Reply badge simply disappeared on the re-read, so a sent reply looked like a row that never asked.

### Depends on

- The row's wash is L6's on the phone, MO-9 B (#2758, not merged here): its CSS paints `.ch-calm-agenda > li[data-ch-saved]`.
  This change sets the attribute and adds no wash CSS of its own, so until #2758 lands the badge swap shows and the wash
  does not. Not merged into this branch, by choice: it degrades cleanly without it.

### Verification

- `screens/calendar/__tests__/reply-lands.test.tsx` (`myAnswer`'s rules; first paint has no landing; Reply to Going lands
  on the viewer's row only, with `data-ch-saved`, and clears after 520 ms); motion gate green (no new keyframes).
- Screenshots: none taken (code-only session, no dev server or browser).
