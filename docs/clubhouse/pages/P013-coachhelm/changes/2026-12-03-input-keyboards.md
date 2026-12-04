# P013-coachhelm — Changelog

## 2026-12-03 — Ask box, chat rename, cards and plan replies name their keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `chat/Composer.tsx` (Ask box), `History.tsx` (rename), `cards/edit.tsx`, `parts/BriefCard.tsx`, `KnowsPanel.tsx`,
  `SaveCard.tsx`, `file/AnalystRead.tsx`, `IntentSheet.tsx`, `plan/PlanCard.tsx` render `ui/Input` / `ui/Textarea`.
  The Ask box is the message kind (Send); its Return still sends once and Shift+Return adds a line. Card number edits
  open the decimal pad. SaveCard's folder name submits nothing while Create is disabled.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/coachhelm/chat/__tests__/coachhelm-keyboards.test.tsx`: Send sends once, Shift+Return adds a line, with
  and without `phone`.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
