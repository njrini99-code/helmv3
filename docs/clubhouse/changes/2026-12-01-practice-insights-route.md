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
