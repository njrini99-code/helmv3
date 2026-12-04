# P009-qualifiers — Changelog

## 2026-12-03 — The to par works itself out from the strokes and the round's par

```text
Design package: /Users/ricknini/helm-audit-runs/2026-12-03-design-options/input-keyboards.json (KB-1, option A; owner pick)
PR/commit:      agent/keyboard-picks (stacks on #2755)
Contract IDs:   none new (section 05 prose)
Actions:        none (ACT for corrections unchanged)
Data impact:    reads only: Manage selections also reads the round courses, their tees and the rounds
Held items:     none
```

### Changed

- `data/qualifiers.ts` `loadQualifierSelection` hands down `roundPars` (`adjustRoundPars` in `model.ts`, through
  `roundPars` only: the tee's par, else the par every round in the slot agrees on). A failed courses or tees read makes
  every par unknown.
- `AdjustSheet`: with the round's par known the to par is strokes − par, read-only, with "par 72" at its end and a line
  saying where the par comes from; Change types it by hand (± key, the digit pad has no minus) and "Work it out from par
  72" goes back. With the par unknown it is typed by hand with the ± key: never guessed.

### Why

On the iPhone a below-par to par couldn't be typed at all, and a slip between the two numbers put a player in the wrong
place on the board and sent them a wrong notification.

### Verification

- `screens/qualifiers/__tests__/adjust-to-par.test.tsx` (15); existing `selection-adjust`, `qualifier-adjust-outcomes`
  and `qualifiers` tests pass.
- Screenshots: none (code only).
