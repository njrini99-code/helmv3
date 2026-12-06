# P012-classes — Changelog

## 2026-12-03 — Class form: Return walks the fields and Done saves once

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ClassForm`, `ExamSheet`, `ImportSchedule`, `TeamBreakSheet`, `TermSheet` render `ui/Input` / `ui/Textarea`.
  Credits open the digit pad; code → credits → name → instructor → building → room on Return; room's Done saves once;
  notes keep the new line.
- `ExamSheet`, `TermSheet`, `TeamBreakSheet`: the label reads Done, so Return saves through the sheet's hidden submit
  (the kind's Next would have moved to a date). `ClassForm`'s submit comment now says Return walks then saves.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/classes/__tests__/class-form-keyboards.test.tsx` (phone layout): the walk, one save, the newline.
- `screens/home/__tests__/crh-sweep.test.ts` MOB-CRH-8 now reads each `Input`'s written or kind return key (6 fields:
  five next, room done) instead of counting literals.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
