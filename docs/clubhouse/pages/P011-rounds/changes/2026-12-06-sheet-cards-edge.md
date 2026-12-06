# P011 — Changelog

## 2026-12-06 — Rounds sheets: option rows and the scorecard table have an edge

```text
Design package: none (owner, 6 Dec 2026: "fix all in depth", after the sheets and forms audit, PR #2787)
PR/commit:      agent/sheets-audit
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/rounds-track.css`: `.ch-rt-opt` (the round-type and qualifier option rows) and `.ch-rt-mc` (the multi-hole scorecard) read `--ch-elevation-flat`, which is transparent, on the sheet's own paper (1:1). They now read the card elevation, with a forced-colours outline.

### Verification

- `npm run clubhouse:sheets-audit` reports 0 candidates on this branch and 17 on main (7 high and 8 medium card edges, 2 small texts). Style scans, ratchets and `clubhouse:css` pass. Not seen on a screen (code only this week): the edge and shadow of the new cards on a phone and in dark mode are unverified.
