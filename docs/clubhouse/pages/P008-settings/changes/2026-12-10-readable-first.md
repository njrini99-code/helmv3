# P008 — Changelog

## 2026-12-10 — Readable first: Settings on paper

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- **Phone** (`styles/settings.css`): each of the page's groups is one inset
  card. Its heading is the card's top, its rows sit on soft seams, and its
  footnote closes the card.
  - This replaces the Ledger page of 8 Oct, which stripped the cards and drew
    every heading, row and note on the paint under an engraved double rule.
  - The identity row (portrait, name, role) under the title is a card too. Its
    press tints the card's face.
- **Desk** (≥1181px): the section rail is a card that fills its column, so there
  is no dead band between the rail and the reading column.

### Verification

- Looks r1 and r2: `after/r1`, `after/r2` (`*settings*`). Not checked on a real
  iPhone.
