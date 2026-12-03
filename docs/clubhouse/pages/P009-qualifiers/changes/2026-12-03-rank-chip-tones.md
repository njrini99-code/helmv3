# P009 — Changelog

## 2026-12-03 — Qualifiers: the rank chip takes the gain and loss tones

```text
Design package: motion audit 2026-12-03, motion train follow-up
PR/commit: agent/motion-train (#2729)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `RankChip.tsx`: a moved row's chip is `.is-gain` or `.is-loss` (was `.is-up` / `.is-down`), so the chip falls under the gain and loss tone rule (CONS-20, `scripts/clubhouse/check.mjs`).
- `qualifiers.css`: a climb paints `--ch-chart-gain` (was `--ch-green-700`) and a drop paints `--ch-chart-loss` (was the chip's ink), the same pair as the board's own movement mark (`.ch-qf-move`). Both tokens carry night and contrast values; the chip sits on `--ch-bg-surface`, outside the green-board overrides.
- `elevation-roles.test.ts`: the edgeless count for `qualifiers.css` falls 5 to 4.

### Why

- Gains are green and losses are amber (`.claude/rules/clubhouse.md`); the first cut of W7 drew a drop in ink and a climb in a raw green.

### Verification

- Targeted vitest suites (elevation roles and tokens, raw colour, qualifiers), `npx eslint` and `npm run clubhouse:check`. Not seen in Safari or on an iPhone.
