# P003 — Changelog

## 2026-12-10 — Roster: one line under the phone title; SG names its window

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `RosterPhoneCrh.tsx`, `TeamRosterPhoneCrh.tsx`: "Updated 4:52 PM" rides the
  team's line under the title ("Demo University Golf · Updated 4:52 PM"); alone
  only when the team's read failed.
- `Roster.tsx`: the SG/rd header names its window (each player's last 10 counted
  rounds) beside Rds, this season (data bug 3).
- `RosterPhoneCrh.tsx`: the join requests' name opens with its visible words;
  the +N chip and badge figures are drawn from `data-n` (axe
  label-content-name-mismatch).

### Why

- Finding 22: the phone head stacked the team, the read time, then the limit
  line. The desk head's sentence and limit line are owner picks (L-078, Q1, S10)
  and stay.
- Data bug 3: SG/rd and Rds sat side by side over different rounds.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
