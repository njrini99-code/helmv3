# P017 — Changelog

## 2026-12-06 — Practice builder sheets: step rows, player keys and facts have an edge

```text
Design package: none (owner, 6 Dec 2026: "fix all in depth", after the sheets and forms audit, PR #2787)
PR/commit:      agent/sheets-audit
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/practice.css`: in a sheet (`.ch-fsheet` or `.ch-modal`), `.ch-prc-step`, `.ch-prc-player` and `.ch-prc-facts` were the well colour (1.09 to 1.1:1, no edge). They are card paper on the card elevation, as New plan's cards are. The page's own wells are unchanged.

### Verification

- `npm run clubhouse:sheets-audit` reports 0 candidates on this branch and 17 on main (7 high and 8 medium card edges, 2 small texts). Style scans, ratchets and `clubhouse:css` pass. Not seen on a screen (code only this week): the edge and shadow of the new cards on a phone and in dark mode are unverified.
