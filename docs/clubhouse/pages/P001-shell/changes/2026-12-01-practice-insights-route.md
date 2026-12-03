# Changelog

## 2026-12-01 — The frame renders Practice's Insights and hours

```text
Design package: RULES.md section E, F1 and F2
PR/commit: agent/practice-insights
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `shell/nav.ts`: `insights` joins Practice's pages (`CH_PRACTICE_PAGES`), so
  `/golf/dashboard/practice/insights` renders its segment instead of the "not
  rebuilt yet" placeholder. The page gates itself, as the other Practice pages
  do (a player goes to their own Practice).

Page part: docs/clubhouse/pages/P017-practice/changes/2026-12-01-practice-insights.md.
