# Changelog

## 2026-12-01 — Practice insights (minutes vs strokes gained) and planned practice hours

```text
Design package: RULES.md section E, F1 and F2 (owner, 1 Dec 2026: "extend the abilities and function and UI")
PR/commit: agent/practice-insights
Contract IDs: none
Actions: none (read only; Export CSV and Print are client-side)
Data impact: none (reads only)
Held items: none
```

### Added

- A coach's Insights page at `/golf/dashboard/practice/insights`, linked from
  Practice home under the title as "Insights and hours". A player who opens it
  goes to their own Practice.
- Insights: the minutes planned for each area over the last 2, 4 or 6 weeks of
  published plans, with each area's share, Unassigned shown as it is, own work
  apart, and the team's strokes gained for that area beside it (Team stats'
  figure for the window, and its change on the weeks before). Own work is listed
  by player with each player's own strokes gained, coach only.
- Hours: each week's published practices (day, start, end, minutes, own-work
  minutes) against 20 h, labelled "Draft for compliance, not a certified
  record", with Export CSV, Print, and a link to Calendar's Hours log.
- States: a window with no published practice, a read that failed (the page's
  "Insights didn't load", never zero minutes), and strokes gained with no
  rounds, too few rounds, or a failed read, each said in its own words.

Shared part: docs/clubhouse/changes/2026-12-01-practice-insights-route.md.
