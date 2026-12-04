# P007 — Changelog

## 2026-12-03 — SwipeRow can be a list item

```text
Design package: native-feel pick NA-2 (owner, 2026-12-03)
PR/commit:      agent/native-picks
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ui/SwipeRow.tsx`: an `as` prop (`'div'`, the default, or `'li'`) passed to
  its `PresenceRow`, so the Rounds library's phone rows can swipe inside their
  list. Messages' rows keep the default and are unchanged.

### Why

- NA-2 puts Discard behind a swipe on the Rounds library's unfinished rows,
  which are list items.

### Verification

- `ui/__tests__` SwipeRow tests and `screens/rounds/__tests__/rounds-phone-gestures.test.tsx`.
