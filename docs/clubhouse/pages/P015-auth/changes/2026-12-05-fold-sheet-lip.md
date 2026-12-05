# P015 — Changelog

## 2026-12-05 — The phone fold's sheet lands on the dashboard's corners

```text
Design package: none (owner, 5 Dec 2026: "the mobile sign-in motion is sloppy")
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/auth.css` `.ch-au-rise`: the parchment that rises to meet the green bar at the end of the welcome's fold has
  the bar's lip for its top corners (`--ch-radius-xl`, 20px), the dashboard's own. It was `--ch-radius-lg` (16px).
  The curtain that holds this frame over the route change takes the same corners
  (`docs/clubhouse/changes/2026-12-05-signin-handoff-and-back-dim.md`).

### Why

- The fold, the curtain and the dashboard are meant to be one frame on both sides of the route change. The corners
  stepped from 16 to 20px as the curtain lifted.

### Verification

- `__tests__/handoff.test.tsx` (the curtain's corners). Not seen on a device: code only in this session.
