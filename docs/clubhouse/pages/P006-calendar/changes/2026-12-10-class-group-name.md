# P006 — Changelog

## 2026-12-10 — Calendar: a class group's name opens with its visible words

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `class-group.tsx`: the group's accessible name starts "Class Maya 2 more:",
  the order its face and count are drawn in.

### Why

- axe label-content-name-mismatch.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
