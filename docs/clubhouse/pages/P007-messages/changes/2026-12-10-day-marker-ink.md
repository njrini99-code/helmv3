# P007 — Changelog

## 2026-12-10 — The thread's day markers reach 7:1

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/messages-thread.css` (MSG-209): the day marker over a thread ("Jul 17
  7:44 AM") goes from `--ch-crh-ink4` to `--ch-text-secondary`. In ink-4 it read
  5.2:1 on the thread's ground, under the 7:1 aim for text left on the page. Its
  size and weight are unchanged (13px/600, the time at 400).

### Not a defect

- The audit's finding 19, the pinned tile's bubble "clipped to Yo": the last
  message in that thread is "Yo". The bubble shows the whole message.

### Verification

- Look r7: `after/r7/coach_desktop_*messages*`. Messages tests pass.
