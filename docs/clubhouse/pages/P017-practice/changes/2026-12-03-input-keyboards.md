# P017-practice — Changelog

## 2026-12-03 — Score box, builder and library fields name their keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ScoreEntry` (score box: digit pad, pattern `-?[0-9]*`, Done), `ScoreFormatField` (attempts: digit pad, no longer
  `type="number"`), `NewPlanSheet`, `LibraryPages` (minutes: digit pad, digits only, `maxLength` 3 in place of
  `type="number"` min/max), `builder/Builder.tsx` and `builder/Sheets.tsx` render `ui/Input` / `ui/Textarea`.
- The builder's "What you want" box reads Send and sends once. Location ids `ch-prb-place` and `${ids}-place` became
  `-where`, so "place" (a finishing place) is not read as a number.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/practice/__tests__/practice-keyboards.test.tsx`, `practice-plan-keyboards.test.tsx`.
- `detail-pass.test.tsx` now matches `<Textarea` as well as `<textarea` (every multi-line field is still `.ch-textarea`).
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
