# P010 — Changelog

## 2026-12-10 — Readable first: the strip on a card

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/hub.css`: the strip under the title ("2 posts unacknowledged · 7 tasks
  overdue") sits on a card as wide as its figures, on both widths.
  - The loading strip holds the card's height, so the tabs don't move when it
    lands.

### Not changed

- The underline tabs (a non-Segmented family) are not changed in this pass. Five
  sections with counts don't fit a Segmented control on a 402 phone; that is a
  redesign, listed for the owner.
- The desk Ledger sections on the non-Home tabs are not changed either.

### Verification

- Looks r1 and r2: `after/r1`, `after/r2` (`*team-hub*`).
