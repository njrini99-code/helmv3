# Clubhouse — Changelog

## 2026-12-11 — Chart series colours and focus tint

```text
Design package: CoachHelm Ask chart grammar (owner, 2026-12-11: "They need
  more color and contrast")
PR/commit: agent/ask-chart-grammar
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `tokens.css` gains `--ch-chart-s1` to `--ch-chart-s4` (green, gold, blue,
  red, in that order, never cycled) and `--ch-chart-focus-tint`, light and
  night values each. Used by CoachHelm Ask's designed charts
  (`studio/Chart.tsx`); no other piece reads them yet.

### Why

- The designed charts drew every series in greys, and faded the rows the
  answer was not about; the owner asked for more colour and contrast.

### Verification

- Validated with the dataviz palette check on the light card `#faf7ef`
  (all pass) and the night card `#212722` (all pass but green to gold under
  protanopia, 6.9, legal because every series also has its own shape and a
  direct label). Seen in Playwright WebKit at iPhone 17 Pro width, light and
  dark.
