# P016 — Changelog

## 2026-12-03 — Tournaments: the live field's rank chip takes the gain and loss tones

```text
Design package: motion audit 2026-12-03, motion train follow-up
PR/commit: agent/motion-train (#2729)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `tournaments-live.css`: the live field's rank chip (`RankChip`, `.ch-tour-rankchip`) paints a climb with `--ch-chart-gain` (was `--ch-green-700`) and a drop with `--ch-chart-loss` (was the chip's ink), keyed on `.is-gain` / `.is-loss` (was `.is-up` / `.is-down`).

### Why

- Gains are green and losses are amber (`.claude/rules/clubhouse.md`, CONS-20).

### Verification

- Targeted vitest suites, `npx eslint` and `npm run clubhouse:check`. Not seen in Safari or on an iPhone.
