# P013 — Changelog

## 2026-12-06 — CoachHelm evidence panel: the read note has an edge

```text
Design package: none (owner, 6 Dec 2026: "fix all in depth", after the sheets and forms audit, PR #2787)
PR/commit:      agent/sheets-audit
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/coachhelm-thread.css`: `.ch-th-read` was ivory-100 on the panel (1.05:1, no edge). Card paper on the card elevation, with a forced-colours outline.

### Verification

- `npm run clubhouse:sheets-audit` reports 0 candidates on this branch and 17 on main (7 high and 8 medium card edges, 2 small texts). Style scans, ratchets and `clubhouse:css` pass. Not seen on a screen (code only this week): the edge and shadow of the new cards on a phone and in dark mode are unverified.
