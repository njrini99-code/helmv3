# P013 — Changelog

## 2026-12-10 — CoachHelm: the player's views are one Segmented at both widths

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: CH-13930, CH-13931
Actions: none
Data impact: none
Held items: none
```

### Changed

- `PlayerHelmTabs.tsx`: the phone's sideways chip row is gone. The phone draws
  the same `ui/Segmented` as the desk, filling the switch row (`coachhelm.css`
  `.ch-hsw.is-phone > [data-ch-strip] > .ch-seg`), with Development after it as
  a 44pt arrow key named "Development".
- `coachhelm-views.css`: the `.ch-hv-chip*` rules are gone. Ratchets lowered:
  chips-tabs chips (PlayerHelmTabs, coachhelm-views.css out), segmented-weight
  (coachhelm-views.css out).
- `scripts/clubhouse/perf-pages.mjs` note updated: the strip is radios at both
  widths.

### Why

- Finding 18: the player's view switch was chips that clipped at the screen
  edge, unlike the coach's control.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
