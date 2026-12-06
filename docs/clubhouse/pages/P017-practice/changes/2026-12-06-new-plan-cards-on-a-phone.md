# P017 — Changelog

## 2026-12-06 — New plan on a phone: cards you can see, one set of surfaces

```text
Design package: none (owner, 6 Dec 2026, iPhone screenshot: "no contrast with these cards", "different colors for my components all over the place")
PR/commit:      agent/practice-sheet-cards
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/practice.css` (inside the phone's `FormSheet` only): the Practice, Start from and Which practice cards were painted
  with the recessed well's colour (`--ch-well-bg-flat`, ivory-subtle), about 1.1:1 on the sheet's linen, with no elevation.
  They are now card paper (`--ch-card-bg`) on the card elevation (`--ch-elevation-card`), as every card on the linen is.
  A list that opens inside a card (Which practice, after Change) was the card's own colour again, so a card's inside had
  no edge; it is now the well (`--ch-well-bg-flat`), the shared two layers: page, card, well in the card. Rows part on the
  strong rule (`--ch-separator-strong`) the Practice cards use, and the unselected Work on chips take the control edge
  (`--ch-border-control`) the option rings use, in place of the faint card hairline (the pill's own edge variable, so no
  new shadow).
- `screens/practice/__tests__/new-plan-cards-css.test.ts` pins those four rules and that the desk's Modal keeps the well.

### Why

- Owner, 6 Dec 2026: the sheet read as one flat beige with faint boxes, and its cards, toggle, chips and links did not look
  like one set.

### Not done

- The desk's Modal is unchanged (overlay paper, where the well is the right colour).
- Other Practice sheets that draw cards with the well colour (the builder's block and step sheets, the library's) were not
  re-checked; `.ch-prc-grp` and `.ch-prc-pick` wherever they appear in a phone sheet take this.
- Under the "Pick none and CoachHelm goes by your team's numbers" line the sheet's body ends close to the card's edge on
  the screenshot; that is the shared form sheet's scroll area and was left alone.

### Verification

- The new test, the CSS gate and the stylesheet scans pass. Not seen on a screen (code only this week): the contrast of the
  cards on the linen, the card elevation inside the sheet and dark mode are unverified until a phone look.
