# P001-shell — Changelog

## 2026-12-03 — Report a problem, suggestions and quick chat name their keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ReportProblem`, `SendSuggestion` (notes: Return is a new line), `quick-chat/QuickChatThread` (message) and the hidden
  `ch-qc-kbd` proxy in `QuickChatProvider` (message kind) render `ui/Input` / `ui/Textarea`.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `shell/__tests__/shell-keyboards.test.tsx`: Report a problem keeps a new line and sends nothing.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
