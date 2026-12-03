# P017 — Changelog

## 2026-12-03 — Practice: library groups and builder blocks leave in place

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `LibraryPages.tsx`: the groups list runs through `ListPresence`.
- `builder/Builder.tsx`: the plan's blocks and the suggestions run through `ListPresence`: a deleted block or a skipped suggestion shrinks and fades in place and the plan closes up; Move up / Move down slides the swapped blocks (FLIP); a duplicate rises in.

### Why

- Motion audit 2026-12-03 (lane 4: F3 / L1).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
