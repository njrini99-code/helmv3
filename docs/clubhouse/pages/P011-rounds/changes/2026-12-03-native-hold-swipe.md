# P011 — Changelog

## 2026-12-03 — Rounds on the phone: hold for the menu, swipe an unfinished round to Discard (NA-1, NA-2)

```text
Design package: native-feel picks NA-1, NA-2 (owner, 2026-12-03, option A each)
PR/commit:      agent/native-picks
Contract IDs:   CTL-P011-177 (new: the rows' screen-reader Actions button)
Actions:        none new (Discard is deleteInProgressRound, unchanged)
Data impact:    none
Held items:     none
```

### Changed

- `screens/rounds/RoundsLibrary.tsx`: on the phone both row menus take
  `touchHold`, so holding a round opens its menu: a posted round shows Open
  round and Scorecard, an unfinished one Continue and Discard round. The
  "more unfinished" rows lose their trash key and become `SwipeRow`s whose
  trailing action is Discard; a full swipe or a tap on it opens the same
  "Discard this round?" question as before. A hidden-until-focused "Actions
  for the round at …" button opens the same menu as a sheet for VoiceOver.
  The desk is unchanged (trash key and right-click menu).
- `screens/rounds/parts.tsx`: `RoundRow` hands the menu's pointer-down to the
  link along with its own press, so a hold on a posted row opens the menu.
- `ui/SwipeRow.tsx`: takes `as="li"` so a swipe row can be a list item.
- `styles/rounds.css`: the swipe row's layout in the phone list.

### Why

- Owner picks NA-1 and NA-2: a trash key on every row read as clutter, and a
  hold is how an iPhone list offers a row's actions. A posted round never
  swipes. The in-progress card above keeps its Discard (PR #2758 reworks that
  card).

### Verification

- `screens/rounds/__tests__/rounds-phone-gestures.test.tsx`: hold opens each
  menu with the press tick, the click after a hold is swallowed, slop cancels
  the hold, no trash key on the phone, a full swipe asks with one warning and
  discards nothing, and the Actions button opens the sheet. Not yet seen on an
  iPhone.
