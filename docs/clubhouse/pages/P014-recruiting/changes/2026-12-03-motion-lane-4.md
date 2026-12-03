# P014 — Changelog

## 2026-12-03 — Recruiting: removed prospects leave in place

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `RecruitingPhone.tsx`, `RecruitingDesktop.tsx`: the list and the table rows run through `ListPresence`; a stage, search or sort change is a cut (`view`), a removal shrinks and fades in place.
- `recruiting.css`: `box-shadow` transitions are gone (F6).

### Why

- Motion audit 2026-12-03 (lane 4: F3 / L1, F6).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
