# P002-home — Changelog

## 2026-12-03 — Home: the live card pulses for a new score and says how fresh it is

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 3; decisions in its section 11)
PR/commit:      agent/motion-l3
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-seen:goal:<id>)
Held items:     none
```

### Changed

- Live now: the header dot pulses 2 to 3 times (`.ch-pulse`) when a new score posts, then rests; never on first paint
  or a poll that brought nothing. Beside the title, "Updated just now" / "N min ago" / "N h ago".
- The day timeline's now-line and the countdown stay still (W10), now under test.
- Removed a duplicate Animations-off rule for the legs bar.
- The agenda link's hover underline sits inside `@media (hover: hover) and (pointer: fine)`, so a tap never leaves it stuck.

### Why

Motion audit 2026-12-03, Lane 3. The cross-page entry: `docs/clubhouse/changes/2026-12-03-motion-lane3-data-widgets.md`.
