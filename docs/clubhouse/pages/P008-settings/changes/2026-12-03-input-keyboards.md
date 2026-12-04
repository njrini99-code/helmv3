# P008-settings — Changelog

## 2026-12-03 — Settings fields require a keyboard; Return keys fixed

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `parts.tsx` `Field` and `phone/ui.tsx` `FieldRow` require a `kind` and render `ui/Input`; 46 callers in Account,
  Team, Golf, course location and their phone pages name one (names, email, passwords current vs new, handicap
  decimal, grad year digits, phone tel, join code capitals, the rest text).
- Desk "New email" reads Send (its Return sends the confirmation; it read Next). "Current password", desk and phone,
  reads Next and moves to the new password (it read Go; on the phone Go submitted Update with two boxes empty).

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/settings/__tests__/settings-keyboards.test.tsx` (7 tests), `field-hydration.test.tsx` updated for `kind`.
- Existing `settings.test` passes.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
