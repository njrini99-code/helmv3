# Tournaments — Changelog

## 2026-12-10 — Dead CSS and old-path imports removed

```text
Design package: old layers out (PR2, 2026-12-10)
PR/commit: agent/old-layers-out
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- Cleanup with no visible change: CSS classes no code draws were deleted from
  this page's stylesheets, and imports that went through old-path re-export
  files now name the real module (`lib/golf/class-day-shape`,
  `lib/native-haptics`, the tournaments data module). Element-by-element
  style comparisons in WebKit before and after showed no difference.
