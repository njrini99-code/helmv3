# P005-stats-player — Changelog

## 2026-12-03 — Goal sheet and stats notes name their keyboards

```text
Design package: none (input-keyboards brief, 3 Dec 2026)
PR/commit:      agent/clubhouse-input-keyboards
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `GoalSheet` (target: decimal pad, Done saves once) and `StatsPlayer` (notes) render `ui/Input` / `ui/Textarea`.
  The target keeps `type="number"` as before.
- Propose a focus area: "What to work on" reads Done and Return proposes it (52001), rather than moving to the note.

### Why

Many fields opened the full letter keyboard for a number, showed a return key that did nothing or the wrong thing, or
named no autofill. Every Clubhouse field now goes through `ui/Input` / `ui/Textarea` with a required `kind`
(`ui/keyboard.ts`), and `helm/clubhouse-input-keyboard` keeps a raw field from shipping without one.

### Verification

- `screens/stats/__tests__/goal-sheet-keyboards.test.tsx`: one goal per Done; an empty Done saves nothing.
- `npx eslint src/clubhouse` with the new rule: exit 0.
- Screenshots: none (code only). The keyboard iOS shows, focus zoom and keyboard covering are unconfirmed in real
  Safari and on the iPhone (S/D).
