# P006 — Changelog

## 2026-12-10 — Readable first: the phone's Day on paper

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed (phone, `styles/calendar.css`, end of file)

- **The week strip is a card.** The card is on each week page (`.ch-wks-page`),
  not on the strip, because ui/WeekStrip measures its sliding plate in the
  strip's own box.
- **Each day page of the pager is a card**, so a swipe brings the next day in on
  its own sheet.
  - The day's heading is the card's top, with no engraved double rule over it.
  - The empty day ("Nothing on this day", New event) sits inside the card.
- **Both pagers keep 8px under the cards** for their shadow, taken back from the
  gap under them.
- **The loading Day** (`.ch-calm-skel__week` and the day after it) wears the
  same two cards, so nothing moves when the Day lands.
- **Forced colours.** The new cards draw an outline.

### Not changed

- Month's chosen day and List's days still sit under their rules on the paint.
  The desk is unchanged: the week grid is already a card.
- The drag-to-move timeline (P-4 4.7) was not exercised after this change.

### Verification

- Look r6:
  `~/helm-audit-runs/2026-12-10-golfhelm-ultra-polish/after/r6/coach_phone_*calendar*`,
  W 402 light and dark. No run is under its floor.
  - The selected day "T 10", 5.20 on the paint before, now sits on the card.
- Calendar tests pass. Not checked on a real iPhone.

### Fixed after the cold re-score

- **The seam is gone from the cards' right edge.** The pages of both pagers sat
  edge to edge, so the next day's card cast its shadow into view at the right
  edge, and the strip's shadow was cut square there.
  - Each page now draws its card behind its content (`::before`, inset 8px).
  - The pagers bleed 8px past the column and each page takes the 8px back. The
    cards stay on the column, 16px apart, and the content box keeps its width,
    so WeekStrip's plate measures as before.
