# P013 — Changelog

## 2026-12-05 — A player's file in waiting says "Loading", so the shell knows it is a loading state

```text
Design package: none
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `file/FileSkeleton.tsx`: the busy page had no label. It now reads "Loading Jonah’s file" (or "Loading
  this player’s file"), the mark the shell uses to find a route's loading state (RouteFrame's arrival fade,
  the top bar hiding its actions, the sign-in curtain's wait).

### Verification

- `npm run test:file` on `screens/coachhelm` and `__tests__/skeleton-shapes.test.tsx`: 978 pass.
- Not seen on a screen (owner's code-only rule this session).
