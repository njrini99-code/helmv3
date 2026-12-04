# P003-roster — Changelog

## 2026-12-03 — Invite by email: Send sends; notes name their keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `InviteByEmail`: the email keyboard reads Send; Return on a typed address makes a chip, and Return on the empty field
  with addresses ready (and none to fix) sends them once (before, it did nothing).
- `Roster` (the read-only invite link: url kind) and `RosterPeek` (notes) render `ui/Input` / `ui/Textarea`.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/roster/__tests__/invite-email-keyboards.test.tsx`: chip on Enter; one send even on a double press; no send
  while an address can't be read.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
