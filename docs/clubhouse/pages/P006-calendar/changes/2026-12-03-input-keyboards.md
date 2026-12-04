# P006-calendar — Changelog

## 2026-12-03 — Event editor and calendar sheets name their keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `editor.tsx`, `editor-round.tsx`, `cancel-round.tsx`, `extras.tsx`, `hours/sheets.tsx`: fields render `ui/Input` /
  `ui/Textarea`. Hours open the decimal pad; title, location and the one-line cancel and extras reasons are text;
  notes keep Return as a new line.
- The event editor's title and location read Done: Return publishes, through the form's hidden submit, as it did.
- The event editor's Date and Time stay native pickers (`ui/PickerHost.tsx`, logged in the shared fragment).

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/calendar/__tests__/calendar-keyboards.test.tsx`: title, location and notes keyboards; the title's Done
  publishes once; notes keep a new line.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
