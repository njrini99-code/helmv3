# Practice — Changelog

## 2026-12-10 — Insights tab is "Planned hours"

```text
Design package: one name, one place (PR3, 2026-12-10)
PR/commit: agent/one-name-one-place
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- The Insights page's second tab and its title read "Planned hours" (was "Hours"
  / "Practice hours"); the link on Practice home reads "Insights and planned
  hours"; its export toast says "Planned hours exported". "Practice hours" is
  Calendar's attended log alone (`InsightsPage.tsx`, `PracticeHome.tsx`).
