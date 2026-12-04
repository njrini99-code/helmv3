# P014-recruiting — Changelog

## 2026-12-03 — Prospect form names its keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ProspectForm`: the local `Field` requires a `kind` (names, email, tel, class year on the digit pad, state in
  capitals) and renders `ui/Input`. Return in any field saves the prospect (CH-14913), so every field reads Done.
  `Documents` renders `ui/Input`; its title reads Done (Return uploads, through the hidden submit).

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- Existing `recruiting.test` CH-14905 CH-14913 (Enter adds a prospect) passes.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
