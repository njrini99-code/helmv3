# P014 — Changelog

## 2026-12-10 — Readable first: Recruiting on paper on the desk

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed (desktop, `styles/recruiting.css`)

- **The recruiting calendar line in the head** ("Division I · Quiet period", and
  what that allows) is a card as wide as its words.
- **The pipeline is a card.** Its four stage filters keep their hairline
  columns.
- **The list and the open prospect share one sheet**, split by the Ledger's
  hairline. Before, all three sat on the canvas under the Ledger of 7 Oct.
  - The sheet's 20px inset and the 24px gap to the panel keep the search and the
    sort on one row at 1440 with the panel open. The list's container query
    wraps them at 620px.
- **The loading head holds 177px**, measured in WebKit at 1440. It was 152px,
  before the calendar line had a card.
- **Forced colours.** The three new surfaces draw an outline where their shadow
  drops out.
- Chosen over three separate cards in a blind pair, judged in both orders; both
  passes picked this one. The shots are in
  `~/helm-audit-runs/2026-12-10-golfhelm-ultra-polish/options/` (`rec-A-*`,
  `rec-B-*`, `KEY.txt`).

### Verification

- In WebKit at 1440, the head is 177px and the toolbar is one 52px row.
- In the look at 1440, light and dark, no run is under its floor and none is
  under 7:1 on the paint.
- The phone is not changed.

### Changed (phone)

- The recruiting period line ("Division I · Quiet period" and the three lines of
  what it allows) sits on a card under the title. It was on the paint (audit
  finding 23).

### Fixed after the cold re-score

- **The list's Class and Hometown columns are back on the desk.** The sheet's
  edges had taken 32px from the list: 636px at 1440 with the panel open, 668px
  before. That put it under the 660px container query that folds both columns
  under the name.
  - On the sheet they keep their columns down to 620px, where the search and the
    sort wrap, and fold with them below it.
  - With the next-step column showing, the 820px rule still folds them, as
    before.
