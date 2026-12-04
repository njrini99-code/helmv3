# P009-qualifiers — Changelog

## 2026-12-03 — Qualifier form and Adjust sheet open the digit pad for numbers

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `QualifierForm` (rounds, squad size, picks: digit pad; description a note), `AdjustSheet` (strokes, to par: digit
  pad; note) and `QualifierSelection` render `ui/Input` / `ui/Textarea`. The exempt reason's Done creates once.
- Return in any one-line field of the form submits it (92002), so name, rounds, course, squad and picks read Done
  (the kind's Next would have moved focus instead).
- Known, unchanged: "To par" takes negatives and the digit pad has no minus key (as before); a sign control is a follow-up.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/qualifiers/__tests__/qualifier-form-keyboards.test.tsx` (each one-line field: Done, one submit, one
  create), `adjust-sheet-keyboards.test.tsx`; existing `qualifiers.test` 92002 and `qualifier-f06` pass.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
