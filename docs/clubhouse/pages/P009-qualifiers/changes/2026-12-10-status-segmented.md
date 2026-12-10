# P009 — Changelog

## 2026-12-10 — Qualifiers: the status filter is a Segmented; one-day dates

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: CH-09601
Actions: none
Data impact: none
Held items: none
```

### Changed

- `QualifiersList.tsx`: the All, Active and Concluded filter is `ui/Segmented`
  (a radio group named "Filter qualifiers by status"), each count a `.ch-qf-n`
  after its label. The press ticks once, from the Segmented; the list keeps its
  breadcrumb. The hand-rolled `.ch-qf-pill` rules are gone.
- `QualifiersSkeleton.tsx` and `qualifiers.css`: the filter's skeleton is the
  Segmented's height (36 desk, 44 phone, full width on the phone).
- `model.ts` `endedLive` takes the start date: a one-day qualifier with no end
  date is past its last day after it (data bug 1). `QualifiersList`,
  `QualifierDetail` and `RoundsShowcase` pass it.
- Ratchets lowered: chips-tabs (QualifiersList out), segmented-weight
  (qualifiers.css 7 to 4). CTL-P009-058 tombstoned by `clubhouse:controls`.

### Why

- Finding 13: the filter was chips, not the segmented control every other page
  uses.
- Data bug 1: a one-day qualifier without an end date stayed Active forever.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
