# P001 — Changelog

## 2026-12-03 — A section keeps its place; a status-bar tap goes to the top (NA-3, NA-4)

```text
Design package: native-feel picks NA-3, NA-4 (owner, 2026-12-03, option A each)
PR/commit:      agent/native-picks
Contract IDs:   CH-1904 (narrowed: a strip switch now keeps the section's place)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `lib/section-scroll.ts` (new) and `shell/RouteFrame.tsx`: on the phone a
  strip tap to another section is noted, and that section's RouteFrame puts it
  back where it was left in its first frame. A drill-in, a link and a pushed
  screen still open at the top; a retap still scrolls to the top (CH-1907). A
  write that changes a section (`invalidatePrefetchTabs`) or a team switch
  drops every kept place. The desk is unchanged.
- `shell/status-tap.ts` (new), mounted by `shell/ClubhouseShell.tsx`: in the
  app, `@capacitor/status-bar`'s `statusTap` scrolls the open sheet, else the
  top uncovered pushed screen, to its top. Never on a tracked round or with the
  keyboard up; smooth with motion on, at once otherwise; no haptic.

### Why

- Owner picks NA-3 (it reverses CH-1904 for a section switch, approved) and
  NA-4: each tab keeps its place on an iPhone, and a status-bar tap goes to the
  top of whatever is in front.

### Verification

- `lib/__tests__/section-scroll.test.tsx`, `shell/__tests__/status-tap.test.tsx`,
  and the existing `route-frame-scroll`, `team-switch` and
  `rounds-return-state` tests. Not yet seen on an iPhone; the status-bar tap
  only in the app.
