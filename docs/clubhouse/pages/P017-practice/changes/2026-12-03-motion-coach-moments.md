# P017-practice — Changelog

## 2026-12-03 — Run: the next block rises into Now and leaves Up next (MO-8)

```text
Design package: motion options 2026-12-03 (motion-2), MO-8 option A, owner pick
PR/commit:      agent/motion-coach
Contract IDs:   131605 (CH-13640, catalog/coachhelm.md 136xx)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- When a block ends, Now's name and times and the Then line swap through `ui/Swap` (settle) keyed on the block, and the
  block's row leaves Up next through `ListPresence` while the rows below close up.
- `nextBoundary` sets a timer for the start, a block's end or a group's next stop, so the handoff (and W11's done
  line) lands on time instead of up to 30 s late.
- No haptic; the score keypad is never inside a swap; a shift keeps the block, so its times change in place.
- On the last block the Then line goes with the block, and Up next's last row gives way to "This is the last block." at
  once (the list unmounts with its last row).

### Why

The audit named this handoff (W11, "block handoff through Swap"); PR #2729 built only the done line. Before, the title,
its times, the Then line and Up next all changed in one frame. CONTRACT §16 is DEFINED now.

### Verification

- `plan-run-handoff.test.tsx` (new): the boundary timer, the leaving copies, the leaving row, Reduce Motion and
  Animations off, no haptic, no keypad in a swap. The four existing Run tests pass.
- Code only (machine constraint for this lane): no browser or device check; no screenshots were taken.
