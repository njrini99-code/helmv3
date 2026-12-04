# P007-messages — Changelog

## 2026-12-03 — Pinning lifts the tile into Pinned as its row leaves Recent (MO-18)

```text
Design package: motion options 2026-12-03 (motion-2), MO-18 option A, owner pick
PR/commit:      agent/motion-coach
Contract IDs:   71610 (CH-7610)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `PinTile`'s root is a `PresenceRow` in a `ListPresence` inside the Pinned card: a new pin rises in over the base beat
  in the same beat its Recent row shrinks out; an unpin, or a pin the server refuses and reverts, shrinks out while the
  faces beside it close up.
- The Pinned and Recent cards are rows of an outer `ListPresence` (cut on a filter or search change, as Recent's rows
  are), so a first pin's card arrives while Recent slides down, and the last unpin's card leaves before Recent closes up.
- The desk's conversation swap and the phone's filter swap (CH-7605, CH-7606) crossfade over 180 ms under Reduce Motion
  now (the shared `Swap` change).

### Why

Half of the move was animated (the row leaving Recent); the tile snapped into Pinned. A pin is rare and deliberate, so
the motion never repeats on routine use. Haptics are unchanged.

### Verification

- `inbox/__tests__/pin-lift.test.tsx` (new, rows' content stubbed): first paint, the tile's rise beside the row leaving,
  an unpin, the first and last pin's cards, Reduce Motion and Animations off. The messages suites pass.
- Not verified: the nested presence (the cards and their rows moving in the same beat) on a device, the risk the option
  named. Code only for this lane: no browser, no screenshots.
