# P007-messages — Changelog

## 2026-12-03 — Composers and polls: Return does what its key says

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- Thread composer, New message (desk and phone), announcement forms, message modals and polls render `ui/Input` /
  `ui/Textarea`.
- Polls (`polls.tsx`): Return in the question moves to choice 1; each choice but the last moves on; the last row puts
  the keyboard away (it read Done and did nothing, or read Next on an empty row and did not move). Cmd+Return sends once.
- Phone New message (`details/PhoneNewMessage.tsx`): the recipient search reads Search until someone is chosen (it read
  Next with no next field), then Next to the message box.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/messages/__tests__/messages-keyboards.test.tsx` (11 tests): desk Return sends once and Shift+Return adds a
  line; phone Return adds a line; the poll walk; the phone recipient search.
- Existing `messages`, `messages-polls`, `poll-add-choice`, `avatar-sizes` tests pass.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
