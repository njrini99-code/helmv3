# P002 — Changelog

## 2026-12-10 — Readable first: the coach's head on paper

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     owner sign-off: the coach's desk head is a card while other pages keep their title on the paint
```

### Changed

- **Desk (coach).** The head is one paper card (`ch-h-head--card`,
  `styles/home.css`). It holds the date, the greeting, the brief ("7 players
  haven't posted a round in 75 days…", names still open their peek, HOME-7) and
  the two actions, Message team and New event. The class line is the card's last
  row, under a hairline (`CoachHome.tsx` passes `ClassHomeLine` into
  `DeskHead`). Before, it was its own line on the canvas under the head.
  - The first-run head and the loading head (`SkeletonDeskHead`) wear the same
    card, so the head doesn't change shape between loading, the first run and
    the loaded page.
  - Chosen over option A (the brief alone on a card, the title on the paint) in
    a blind pair, judged in both orders; both passes picked this one. The shots
    are in `~/helm-audit-runs/2026-12-10-golfhelm-ultra-polish/options/`
    (`home-A-*`, `home-C-*`, `KEY.txt`).
  - Player Home is held as built (owner, 7 Nov) and is unchanged.
- **Phone (coach).** The brief is a card under the greeting, and the class line
  is a card. It was a ruled row on the paint.
- **Forced colours.** The new paper surfaces draw an outline where their shadow
  drops out (the elevation test's rule).
- **Test.** `__tests__/home.test.tsx` CH-2308 now pins the head's class as
  `ch-h-head ch-h-head--card`. It still checks that the first run matches the
  loaded page.

### Verification

- Home tests (41 files, 309 tests) pass. Elevation roles pass.
- Look rounds: `after/r1`, `after/r2`, and `options/`. Coach phone runs on the
  paint under 7:1 went from 16 to 1 across six tabs.
- Not checked on a real iPhone.
