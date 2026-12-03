# P012 — Changelog

## 2026-12-03 — Classes: a removed class leaves in place

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `ClassesView.tsx`, `parts.tsx`: the desk deck runs through `ListPresence` and each `ClassCard` is a `PresenceRow`: a removal shrinks to .96 and fades over 180 ms, the deck closes up over 260 ms; an addition rises 8 px.

### Why

- Motion audit 2026-12-03 (lane 4: F3 / L1): removals snapped.

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
