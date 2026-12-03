# P001 — Changelog

## 2026-12-03 — The boot skeleton and What's new wait in their pages' shapes

```text
Design package: none (Clubhouse placeholders audit, 3 Dec 2026, items 7 and 24)
PR/commit:      claude/ch-placeholders-skeletons
Contract IDs:   none new (CH-13430 reworded in its test)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `shell/BootSkeleton.tsx`: away from Home, the shell's first paint is the empty busy frame
  (`main.ch-boot-page`, "Loading"), with no generic title bar or rows of its own, so it never
  draws a shape the page then replaces. Home still draws Home's own skeleton (CH-2401).
- `screens/whats-new/WhatsNewSkeleton.tsx`: after the head and the filter, two day sections
  as the page draws them, each its day and count over its rows (the time leading each row on
  a desktop, the phone's rows switched in CSS), in place of a lone bar and four 72px blocks.

### Why

- Clubhouse placeholders audit (owner approved 3 Dec 2026): a loading state shaped like no
  page makes the page jump when it lands.

### Verification

- `shell/__tests__/boot-skeleton.test.tsx` (no title bar or rows off Home; Home's dashboard
  on Home) and `screens/whats-new/__tests__/whats-new-skeleton.test.tsx` (CH-13430).
- Screenshots: none taken (no local build); behavior covered by unit tests.
