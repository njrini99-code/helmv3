# P017 — Changelog

## 2026-12-10 — Practice: a plan section is one card

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `practice.css`: a section with a heading and plan rows (This week, Coming up,
  Past plans) is one card, its heading inside it and its button at its foot; the
  rows inside drop their own card. On a desk it keeps the reading measure.
- `PlayerPracticeHome.tsx`: the player's "This week" heading is screen-reader
  only, as the coach's is.

### Why

- Finding 15: the week strip and the section heads sat on the background over
  loose cards.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
