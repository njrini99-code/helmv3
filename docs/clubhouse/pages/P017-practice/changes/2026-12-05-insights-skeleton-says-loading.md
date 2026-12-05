# P017 — Changelog

## 2026-12-05 — The Insights loading state says "Loading", so the shell knows it is one

```text
Design package: none
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `InsightsSkeleton.tsx`: the busy page was labelled "Practice insights". The shell finds a route's loading
  state by `main[aria-busy='true'][aria-label^='Loading']` (RouteFrame's arrival fade and hold, the top bar
  hiding its actions, the sign-in curtain's wait), so Insights was none of those. It is now "Loading
  practice insights".
- `__tests__/skeleton-shapes.test.tsx` (shared): six route loading states that no page test pinned are one
  busy page with bars and nothing to press, and every written-out `<main aria-busy="true">` says Loading.

### Verification

- `npm run test:file` on `__tests__/skeleton-shapes.test.tsx`, `screens/coachhelm`, `screens/practice`: pass.
- Not seen on a screen (owner's code-only rule this session).
