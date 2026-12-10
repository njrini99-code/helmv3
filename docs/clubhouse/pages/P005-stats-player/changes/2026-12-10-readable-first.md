# P005 — Changelog

## 2026-12-10 — Readable first: the player's desk sections keep their cards

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/stats.css` (desktop, `.ch-st[data-canopy]`): the Ledger rules of 7 Oct
  that stripped `.ch-st-card`, `.ch-yb`, `.ch-sgt` and `.ch-lg` of their card
  are gone.
  - Section titles, notes and tables (Season bests above all) sit on paper
    again. They already did on the phone, and the skeleton already drew them as
    cards.
  - "Overview" on the canvas stays: it is the Stats v7 exception (owner, 31
    Oct).

### Verification

- Look r2 at C 1440, scrolled: see the audit's polish log. Not checked on a real
  iPhone.
