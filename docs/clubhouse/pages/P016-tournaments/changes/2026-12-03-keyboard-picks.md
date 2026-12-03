# P016-tournaments — Changelog

## 2026-12-03 — The nines finish the total; typed scores keep themselves until they save

```text
Design package: /Users/ricknini/helm-audit-runs/2026-12-03-design-options/input-keyboards.json (KB-2, KB-3, option A; owner picks)
PR/commit:      agent/keyboard-picks (stacks on #2755)
Contract IDs:   CH-16581 (copy: the Leave question names the kept draft); none new
Actions:        none
Data impact:    none (drafts live on the device only)
Held items:     none
```

### Changed

- `score-entry.ts`: `fillNines`, pure. Two of the round total and its nines fill the third when the two are whole
  numbers in range and the result is too (a nine 10 to 100, a total 20 to 200), on a played 18-hole round. A field the
  coach typed, or is typing in, is never written; a disagreement the coach typed still fails `validateScore`.
- `LiveRound` score sheet: the filled field sits in the inset well with the sum it used ("74 − 36") and a line under the
  nines; a keystroke there makes it the coach's. The total shows its to par ("+2 par 72") whenever every hole's par is
  known. What the coach types is kept as a draft per round and player and offered back on reopening; a draft typed over
  a score that changed since is set aside and said.
- `HoleEntry`: every keystroke is kept as a draft per event (all rounds), offered back on reopening less any row whose
  card changed or was submitted since (`hole-draft.ts`, pure), which is set aside and said. Save or Start over forgets
  it; Leave keeps it, and its question now says so.

### Why

The commonest score-sheet mistake was nines that don't add up, and ninety typed holes were lost to one closed tab or a
killed web view.

### Verification

- `__tests__/fill-nines.test.ts` (table), `hole-draft.test.ts` (table), `live-score-fill.test.tsx`,
  `hole-entry-draft.test.tsx`; existing live and hole-entry keyboard tests pass.
- Screenshots: none (code only). Before/after shots of the filled nine, the to par and the draft offer are still owed.
