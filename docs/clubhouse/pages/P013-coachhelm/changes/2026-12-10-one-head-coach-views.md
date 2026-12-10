# CoachHelm — Changelog

## 2026-12-10 — A coach's Standing and Deep dive open on one title on the phone

```text
Design package: one version of everything (owner, 10 Dec 2026)
PR/commit: agent/old-layers-out
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- Phone: a coach's view of one player (Deep dive and Standing, reached from
  the player file) drops the "CoachHelm" eyebrow and the board's double rule
  over its title, as a player's own views and the coach's Track record do
  ("one title per screen"); the pushed screen's back key already says
  CoachHelm (`views/Frame.tsx`, `tight` head).
- Phone: that view's Deep dive / Standing switch spans the row, as the
  player's switch and the file's Coach view switch do (S6, 10 Dec 2026;
  `PlayerHelmTabs.tsx`, the shared switch's own `block`).
- Cleanup with no visible change: the unused tool card parts and dead CSS
  classes in the CoachHelm and Ask stylesheets were deleted.
