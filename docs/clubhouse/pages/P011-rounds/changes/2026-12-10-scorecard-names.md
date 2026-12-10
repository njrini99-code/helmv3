# P011 — Changelog

## 2026-12-10 — Rounds: the tracker's Scorecard key and hole numbers name what they show

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `RoundTracking.tsx`: the Scorecard key is named by its visible words (no
  separate `aria-label`). `parts.tsx`: a hole's number is followed by a space,
  so "Hole 4" reads as words.

### Why

- axe label-content-name-mismatch.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
