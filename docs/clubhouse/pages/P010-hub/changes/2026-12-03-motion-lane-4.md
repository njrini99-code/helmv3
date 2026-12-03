# P010 — Changelog

## 2026-12-03 — Hub: the RSVP plate slides, a task tick no longer snaps

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `parts.tsx`, `hub.css`: the chosen RSVP answer's fill is a plate (`.ch-hb-rsvp__plate`) that `useSlidePlate` slides between answers (base beat, iOS curve; Reduce Motion fades it in place). The roving-radio ref is now stable (one observer per mount).
- `hub.css`: a task check's fill grows from .6 and its check fades in (opacity and scale); Reduce Motion drops the scale. The RSVP tally bar's `flex-grow` transition and a row's `box-shadow` transition are gone (F6); the selected-paint record falls 12 to 11.
- Round 2: the RSVP reply tally (`ReplyMeter`) glides to new counts: each segment is drawn from its old box (translateX and scaleX from the left edge) over the base beat on the iOS curve, only on a real change after mount; Reduce Motion and Animations off show it at once.

### Why

- Motion audit 2026-12-03 (lane 4: L2, F6).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
