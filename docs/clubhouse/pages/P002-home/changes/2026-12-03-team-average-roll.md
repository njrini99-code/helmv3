# P002-home — Changelog

## 2026-12-03 — Home: the team scoring average rolls its changed digits (fix to #2729's W12)

```text
Design package: motion audit 2026-12-03, W12 (scout finding on #2729)
PR/commit:      agent/motion-picks (#2758)
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Fixed

- **W12 on Home.** The rules name the team scoring average as a hero figure that may roll its changed digits, and
  #2729 rolled it on Stats, but Home's Team scoring still swapped it in place. The Average figure in
  `TeamScoring.tsx` is now a `DigitRoll`. It rolls when a window switch or a re-read changes it: transform only, 280 ms
  on the iOS curve. It never rolls on first paint, and never under Reduce Motion or Animations off. The final value is
  always in the text.

### Verified

- `src/clubhouse/screens/home/__tests__/team-average-roll.test.tsx`. Code only: no browser or device pass.
