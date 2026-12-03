# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Motion lane 3: data widgets move only on earned change

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 3; decisions in its section 11)
PR/commit:      agent/motion-l3
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-seen:goal:<id>)
Held items:     none
```

### Changed

- Every data widget below shows its final value on first paint, moves once when the value changes after mount
  (`useChangedValue`), and shows the end state under Reduce Motion and Animations off. Transform and opacity only,
  except the tape's 44 px dial arc. Shared hooks: `screens/stats/earned.ts`; server-drawn charts use the client leaves
  in `screens/stats/settle.tsx`.
- F1: Team Stats' leg bars and Team Rank's whiskers and dots glide by `spanTransform` / `shiftTransform`; their
  layout is the final geometry from the first frame.
- F3: Round review reserves the record-chip row while history loads, so the hero never drops.
- W2: Post round's tick: the ring fades over 180 ms, the tick draws with `ch-check-ink` over 360 ms on the iOS curve
  80 ms later, and the success haptic fires as the ink starts.
- W3 change chips settle (4 px and a fade, 260 ms); W4 goal bars fill by `scaleX` once per new value since the last
  view, with the success haptic only when a goal is reached; W5 the tape's dial arc moves over 360 ms; W8 the
  sparkline's last point scales 0.6 to 1 over 280 ms.
- W6: Home's live dot pulses (`.ch-pulse`) when a new score posts, then rests; the card always says "Updated N min ago".
  Each live lane (`live/PlayerLane.tsx`, Home, Live, Rounds and the qualifier) beats its player's disc twice for a new score,
  and an on-course lane's sub line ends "· updated N min ago" beside its "thru N" column.
- CoachHelm Ask: the draft's landing (`flyDraftHome`) finishes within 520 ms of the tap, on the iOS curve.
- W9: the scoring chart's range morph eases on the iOS curve token, and is skipped under Animations off.
- W11: Run says "Done · N of M scored", fading in over 180 ms with one success haptic when practice finishes on screen;
  its progress bar is `scaleX`.
- W12: `DigitRoll` on Team Stats' scoring average (phone figure and tape) and a player's SG per round.
- W13: record chips fade in over 180 ms after the review lands, their glyphs scaling 0.8 to 1 over 280 ms, no haptic.
  "Personal best" reads "Best score".
- HoleMotion: the Team board's flight plays only when the stations' figures change while the board is open, never on
  arrival or a revisit (the once-a-session arrival is gone).
- Removed: Home's duplicate Animations-off legs-bar rule, Round card's unused `settle` prop and `is-just` class.

### Why

The motion audit's doctrine: motion is earned by a change the person did not already see.
