# Changelog

## 2026-12-01 — Practice insights joins the routes that file signals

```text
Design package: RULES.md section E, F1 and F2
PR/commit: agent/practice-insights
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `lib/signal-route.ts` lists `/golf/dashboard/practice/insights`, the new
  Practice page, so its errors file under it as the other Practice pages' do.
- `data/team-sg.ts` exports `teamSgRead` (the figure with the rounds it
  counted), so Practice insights reads Team stats' strokes gained over a span of
  days instead of computing its own. Nothing else about the figure changed.
- `shell/nav.ts`: `insights` joins Practice's pages (`CH_PRACTICE_PAGES`), so
  the frame renders `/golf/dashboard/practice/insights` instead of "not rebuilt
  yet". The page gates itself as the other Practice pages do.
- The route and screen counts in `signal-route.test.ts` and
  `every-screen-reports.test.ts` go from 66 to 67, and `practice-gate.test.ts`
  finds ten Practice pages.
