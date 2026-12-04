# P016-tournaments — Changelog

## 2026-12-03 — Score entry opens the digit pad; the grid’s last row Return works

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   CH-16880 (copy of its keyboard row changed); none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `LiveRound` (round total, front, back, withdrew-after-hole: digit pad; every box reads Done and Return saves the
  score once, through the hidden submit, as before),
  `HoleEntry`, `round-actions` (`FieldSheet` places and round totals: digit pad; every box reads Done and saves the
  field, its hidden submit's job), `track-actions`, `EventForm` (the name reads Done: Return saves),
  `fields/TournamentFields`, `ImportResults` and `PlayerEvent` render `ui/Input` / `ui/Textarea`.
- `HoleEntry` grid (CH-16880): Enter moves down a row only when a row is below. On the last player's row the field's
  own key works (Next to the next hole, Done on the last cell puts the keyboard away); before, Return did nothing there.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/tournaments/__tests__/live-round-keyboards.test.tsx`, `hole-entry-keyboards.test.tsx`,
  `field-sheet-keyboards.test.tsx`; existing `tournaments-import.test` passes (22/22).
- `docs/clubhouse/catalog/tournaments.md` CH-16880 row updated.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
