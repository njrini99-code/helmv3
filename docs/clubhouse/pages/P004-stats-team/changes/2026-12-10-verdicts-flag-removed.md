# P004 — Changelog

## 2026-12-10 — Stats: the focus loop's verdict no longer names a flag

```text
Design package: Nick, 10 Dec 2026, remove every feature flag
PR/commit:      agent/flags-out
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- Comments only, in `FocusLoop.tsx` and `stats.css`: the verdict pill
  is drawn whenever the loader put a loop on the focus area.
  `coachhelm_verdicts_v1` was on in production and is removed, so
  nothing changes on screen.
