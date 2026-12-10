# P011 — Changelog

## 2026-12-10 — Readable first: the season figures on a card on the desk

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/rounds.css`: the four season figures beside the Team rounds title
  (Rounds, Average, Under par, Low round, each with its caption) sit on a card.
  The phone already drew them on one.

### Verification

- Look r1, C 1440 light and dark: `after/r1/coach_desktop_*rounds*`. Not checked
  on a real iPhone.
