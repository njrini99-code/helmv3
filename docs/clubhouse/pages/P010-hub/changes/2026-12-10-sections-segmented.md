# P010 — Changelog

## 2026-12-10 — Team Hub: the sections are a Segmented tab list; documents name their size

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: CH-10602
Actions: none
Data impact: none
Held items: none
```

### Changed

- `TeamHub.tsx`: the five sections are `ui/Segmented` in its tab-list form
  (`panel`), so arrows, Home and End move between them and each tab still labels
  its panel by id (`SegOption.id`, new). The press ticks from the Segmented; the
  strip's links tick from the page.
- On a phone the sections say Home, Posts, Travel, Docs and Tasks
  (`HUB_TAB_SHORT` in `lib/hub-tabs.ts`) and share the row whole; a desk keeps
  the full names; a desk tab asking for something keeps its figure.
- The underline tab CSS (`.ch-hb-tabs*`) is gone; both skeletons hold the
  Segmented's place at its height.
- `parts.tsx`: a document's button is named "Open Travel waiver, 46 KB · Oct 10,
  PDF", its visible order, and the file type is drawn from `data-type` (axe
  label-content-name-mismatch).
- Ratchet lowered: chips-tabs tabs (HubSkeleton, HubSkeletonTop, TeamHub,
  hub.css out). CTL-P010-003 tombstoned.
- On a phone a section asking for something carries a dot after its name, not
  its figure (the strip right above says the figure in words): five names and
  five figures do not fit one 402 row whole. In forced colours the dot is
  CanvasText.

### Why

- Finding 9: an underline tab list 34px tall that cut "Tas…" on a 402 phone.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
