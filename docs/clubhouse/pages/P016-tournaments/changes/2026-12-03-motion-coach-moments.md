# P016-tournaments — Changelog

## 2026-12-03 — Lineup moves and counting flips land with the changed-wash (MO-10, MO-14)

```text
Design package: motion options 2026-12-03 (motion-2), MO-10 and MO-14 option A, owner pick
PR/commit:      agent/motion-coach
Contract IDs:   161603 (CH-16690), 161604 (CH-16691)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- Lineup (MO-10): adding, moving or taking out a player washes the spot they took (both spots on a swap), their roster
  place (keyed on where they are, so a full lineup's Full keys stay still), the alternate when that is where they went,
  and the "n of m set" chips. The foot bar's count is washed too, though it is hidden while the draft has changes.
- Live round (MO-14): a score that changes who counts washes the lanes whose Counting chip flipped and the team line's
  "n of m counting in", beside the score washes that were there.
- The wash is now opacity on a layer (`TourWash`, `.ch-tour-wash` in `styles/tournaments.css`) instead of a
  background-colour transition, so it composites; around an opaque chip it is a halo just outside it. The live round's
  two score washes and the lineup's status chip moved onto it (the status chip's wash had been hidden under the chip's
  own fill). Home's arrival wash keeps `.ch-tour-washable`.

### Why

The contract's own grammar for a changed value (D-100): it places the change where it landed, with no new motion.

### Verification

- `coach-moments-wash.test.tsx` (new): first paint, Add, a swap, a chip flip on one lane only, the counting line, the
  520 ms hold, the opacity-only layer. `tournaments-live.test` now reads the wash as `data-changed`; the lineup, B team,
  views and P5 tests pass.
- Code only (machine constraint for this lane): no browser or device check; no screenshots were taken.
