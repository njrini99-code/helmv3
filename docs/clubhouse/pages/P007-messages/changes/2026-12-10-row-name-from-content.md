# P007 — Changelog

## 2026-12-10 — A conversation row is named by its sentence, not an aria-label

```text
Design package: none (Clubhouse presentation quality check, red since 3 Dec)
PR/commit:      agent/clubhouse-check-green
Contract IDs:   none new (MSG-7's wording unchanged)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `inbox/ConvRowButton.tsx`: the MSG-7 sentence ("Travel squad, 3 unread, Eli:
  Bus at 6, 2:14 PM, muted") is a hidden span inside the row, and the drawn
  parts are hidden from assistive tech. With an `aria-label`, axe's
  label-in-name rule (WCAG 2.5.3) wanted the drawn row, which runs title, time,
  "N new", sender and text with no spaces between, inside the name word for
  word. VoiceOver reads the same sentence, once.

### Why

- The UI check's axe pass has failed on Messages since merge train 2 (#2777, 3
  Dec).

### Verification

- `inbox/__tests__/owner-picks.test.tsx`: the computed name still matches MSG-7,
  and `expectLabelInName` (the name opens with the title). All Messages tests
  pass.
- Screenshots: the quality workflow's phone (WebKit) and desk captures on the
  PR.
