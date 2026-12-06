# Changelog

## 2026-12-03 — Calendar: the Practice hours settings read is shared with Practice Insights

```text
Design package: tab-p017-practice design options PRAC-3 (owner pick A, 3 Dec 2026)
PR/commit: agent/practice-picks
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- The read of a team's saved Practice hours settings moved from `data/hours.ts` into `data/hours-settings.ts`
  (`loadHoursSettings`, `readDivision`), which `hours.ts` uses and re-exports, so Practice Insights reads each week against the
  same limits Calendar › Practice hours shows. Calendar's behaviour is unchanged.
