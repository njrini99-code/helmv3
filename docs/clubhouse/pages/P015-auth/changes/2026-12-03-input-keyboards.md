# P015-auth — Changelog

## 2026-12-03 — Auth fields open the right keyboard; Return signs in once

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- Sign in, Forgot password, Reset password, Staff invite, Demo entry, Join a team (`CodeField`) and onboarding's
  fields render `ui/Input`. `GateInput` and `PasswordInput` (`gate-fields.tsx`) now require a `kind`; a password is
  `password` (current-password) or `new-password`, never guessed.
- Sign in: email is the email keyboard with `autocomplete="username"` and Return moves to Password; Password's Go signs
  in once. Join code: capitals, `one-time-code`, Go submits once. Staff invite and demo: name, email, then Go.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/auth/__tests__/auth-keyboards.test.tsx`: keyboards per field; Return moves or submits once, a second Return
  in flight does nothing.
- `auth-hydration-guard.test.tsx` updated for the required `kind`.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
