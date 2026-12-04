# P011-rounds — Changelog

## 2026-12-03 — Round setup and shot entry open the digit pad

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `track/ShotEntry` (distance: digit pad in yards, decimal pad in metres, Done), `track/sheets.tsx` (Edit shot before
  and after: digit pad), `setup/HoleConfig` (yardages: digit pad, Next hole to hole, the last reads Done),
  `setup/AddCourseSheet` (rating decimal, slope digit pad), `setup/CoursePicker` (search) and `CoachNote` render
  `ui/Input` / `ui/Textarea`.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/rounds/track/__tests__/shot-entry-keyboards.test.tsx`, `screens/rounds/setup/__tests__/setup-keyboards.test.tsx`.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
