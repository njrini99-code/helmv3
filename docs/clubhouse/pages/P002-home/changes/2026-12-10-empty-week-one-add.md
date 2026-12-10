# P002 — Changelog

## 2026-12-10 — Home: an empty week has one way to add

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: CH-2309
Actions: none
Data impact: none
Held items: none
```

### Changed

- `HomePhone.tsx` `NoEvents`: the four typed adds (Practice, Qualifier,
  Tournament, Meeting) are gone; the page's New event under the card is the one
  way in, and its editor asks the type. CTL-P002-031 tombstoned; the chip CSS is
  gone.
- `CoachQueue.tsx`: the phone's queue capsule reads "5 not accepted 3 events"
  without the middle dot, so its accessible name holds its visible text.

### Why

- Finding 24: five ways to make one thing on an empty week.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
