# P010-hub — Changelog

## 2026-12-03 — Team Hub sheets name their keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `hub/sheets.tsx` and `trip-edit.tsx`: the shared `input()` helper renders `ui/Input` (text kind, the given `type`
  kept), so trip, hotel and contact fields declare their keyboard, return key and autofill.
- Return keeps submitting: the trip's steps read Go (Return is Next until the last step, then Publish), the trip edit
  reads Done (Return saves), and Assign a task's Task reads Done (Return assigns).

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- Existing `hub.test` "Enter is Next on the trip’s steps and Publish only on the last; Assign a task assigns on
  Enter" passes (it failed with the kind's Next before the hints were set).
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
