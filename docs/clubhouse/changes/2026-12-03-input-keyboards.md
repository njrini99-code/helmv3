# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Input and Textarea: a field names its keyboard

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ui/keyboard.ts` (new): the keyboard kinds (`numeric`, `decimal`, `text`, `name`, `email`, `tel`, `url`, `search`,
  `code`, `password`, `new-password`, `one-time-code`, `message`, `notes`), each setting `type`, `inputMode`,
  `pattern`, `autoComplete`, `autoCapitalize`, `autoCorrect`, `spellCheck` and a default `enterKeyHint`. Whole numbers
  are `type="text" inputMode="numeric" pattern="[0-9]*"`.
- `ui/Input.tsx` (new): `Input` and `Textarea`, `kind` required. Return does what its key says: Next moves to the next
  field in the form, sheet or dialog (a field on its kind's Next reads Done when nothing follows); Done, Go, Send and
  Search submit the form once through its default button (a disabled one submits nothing); outside a form they put
  the keyboard away; a note's Return is a new line; a caller's own `onKeyDown` wins. This is a touch keyboard's
  behaviour (`(pointer: coarse)`, `touchKeyboard()` in `ui/keyboard.ts`): on a desk, with a fine pointer and a hardware
  keyboard, Enter is left to the browser and submits the form as it always did (Article VIII).
- `ui/SearchField.tsx` renders `Input kind="search"`. `ui/PickerHost.tsx`: the typed date/time field (desk) names a
  text keyboard and Done.
- `eslint-rules/clubhouse-input-keyboard.mjs` (`helm/clubhouse-input-keyboard`) and `jsx-a11y/autocomplete-valid` on
  `src/clubhouse/**/*.tsx`; listed in `docs/clubhouse/QUALITY_TOOLING.md`.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `ui/__tests__/input-keyboard.test.tsx` (39 tests): every kind's attributes, overrides, and Return on a touch keyboard
  and on a desk (Enter submits once and does not move; the primitive leaves the keydown to the browser).
- `styles/__tests__/field-font-size.test.ts`: every phone field is at least 16 px with tokens resolved.
- `scripts/clubhouse/__tests__/input-keyboard-rule.test.mjs` (28 cases).
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
