# P005 — Changelog

## 2026-12-10 — Stats (player): the first-run card starts a round

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `StatsPlayerPhoneShs.tsx` `FirstRunCard`: a player sees New round
  (`postRoundHref`), the card's one action; a coach's view of the card has none.

### Why

- Finding 21: the first-run card had no action.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
