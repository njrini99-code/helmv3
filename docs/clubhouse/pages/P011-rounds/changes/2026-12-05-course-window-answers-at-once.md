# P011 — Changelog

## 2026-12-05 — The course page's window toggle answers at once

```text
Design package: none (owner: toggles feel like they do nothing, then jump, 5 Dec 2026)
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `CoursePage.tsx`: the All time / This season toggle took its selected value from the page's data, and the
  address changes only its query (`?w=`), so a tap showed nothing until the server answered. It keeps the
  tapped window and follows the page's window when the page lands.

### Verification

- `npm run test:file` on `screens/rounds` and `screens/tournaments`: 774 pass.
- Not seen on a screen (owner's code-only rule this session).
