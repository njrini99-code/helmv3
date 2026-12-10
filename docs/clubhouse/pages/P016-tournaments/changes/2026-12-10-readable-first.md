# P016 — Changelog

## 2026-12-10 — Readable first: the first run's line on a card

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- **The line has its own card.** `TournamentsHome.tsx` FirstRun shows "2
  tournaments on your calendar to set up" when the calendar already holds
  tournaments. Its compact line (CH-16352) is wrapped in `.ch-trn-lead` and gets
  its own card (`styles/tournaments-home.css`). It sat loose on the paint, with
  its trophy in a left column beside centred words.
- **Its words start beside the trophy**, the row's leading mark.
- The page-size first run (no tournaments on the calendar) is unchanged: it is
  already its own card.

### Verification

- Look r7: `after/r7/*tournaments*`. Tournaments tests pass.

### Fixed after the cold re-score

- **The desk card is centred again.** The start alignment applies only to the
  phone, where the trophy leads a row. On the desk the line stacks under its
  trophy, and start-aligned words between a centred trophy and centred keys
  mixed three alignments.
