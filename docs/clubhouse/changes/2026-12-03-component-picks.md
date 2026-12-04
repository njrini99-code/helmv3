# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Owner picks CB-1 to CB-5: the shared components show what they are doing

```text
Design package: ~/helm-audit-runs/2026-12-03-design-options/component-behaviour.json (CB-1 option B; CB-2 to CB-5 option A)
PR/commit:      agent/component-picks (stacks on #2754)
Contract IDs:   CTL-P007-153 (new: the conversation preview)
Actions:        none
Data impact:    none (CB-4 writes nothing by design)
Held items:     none
```

### Changed

- CB-1 (option B, the owner's change from A), `ui/Toast.tsx`: an Undo key (a
  toast with an action and a clock) carries a 14px ring before its word that
  empties as the time runs (`ToastRing`, `.ch-toast__ring`), drawn from the
  toast's own clock (`ToastClock.total`, `onChange`), so it freezes exactly when
  the clock does (a pointer, focus, a finger, the page hidden), says it is paused
  (`data-ch-paused`, brighter), and empties what is left over the time the clock
  then has. The arc is a `stroke-dashoffset` Web Animation, linear; Reduce
  Motion steps it once a second. The ring is there from the first frame, so the
  key's width and its name ("Undo") never change; it is hidden from assistive
  tech and the title never ticks. `chCountdownAt` is the pure position rule.
  CSS: `styles/ui.css`. Option A's bar was built first and replaced; it does not
  ship. The motion train's L3 draining hairline along the toast's foot (#2729)
  is removed with it: the ring is the one countdown.
- CB-3, `ui/Button.tsx`: on W1's done faces (#2729: label and check stacked in
  one cell, crossfading on the quick beat, so the width holds) the label stays
  in the accessibility tree, so the key keeps its name; `announceDone={false}`
  leaves the announcement to the caller. A done key does nothing when pressed
  (`data-ch-done`).
- CB-2, `ui/Modal.tsx` and `lib/sheet-drag.ts`: `mediumDetent` gives a phone
  sheet two detents and opens it at medium (half the screen, the dim at 0.4, its
  footer `data-ch-sheet-pin` held at the foot of the screen).
  `sheetMediumOffset`, `sheetDetentLands` and `chDetentScrimAt` are the pure
  rules; the numbers (`CH_SHEET_MEDIUM_SHARE` 0.5, `CH_SHEET_MEDIUM_MIN_PX` 120,
  `CH_SHEET_MEDIUM_DIM` 0.4) live in `lib/gesture-rules.ts`. `useSheetMedium`
  sets it up; a drag up, or focus on a field that raises the keyboard, takes it
  to large; a refused close goes back to medium. `lib/dialog-lifetime.ts`
  raises the dim to `chScrimRest`. Every other sheet is unchanged (its inline
  translate is still `''` at rest). CSS: `styles/controls.css`.
- CB-5, `ui/Peek.tsx`: the press-in is the motion train's shared hold-in (L4,
  `lib/hold-in.ts`: a sink to 0.975 from 150 ms toward the 450 ms hold).
  `PeekLift.canLift` says where a hold will lift, and `pressIn="lift-only"`
  (Calendar's `EventPeek`) runs the hold-in only there, so a player's row, a
  cancelled event, a hold offline or in the edge zone keep the plain peek. Every
  other peek still sinks on every hold.
- CB-4, `screens/messages/overlays/GlassMenu.tsx`: an optional `preview` slot
  (`GlassPreview`, placed by `placeGlassPreview`) above the row or a menu that
  flipped up; none under 96px of room. `inbox/row-menu.tsx` shows it for the
  long press only. CSS: `styles/messages-overlays.css`.

### Why

- The owner picked option B of CB-1 and option A of CB-2 to CB-5 (3 Dec 2026):
  "a ring around Undo empties as the 10 seconds run" (CB-1 was changed from A,
  a bar, to B the same day); "the event editor opens at medium so
  the day it clashes with stays in view"; "the Save key turns into its own check
  when the save lands"; "holding a conversation shows a preview of it above its
  menu, without marking it read"; "holding a movable event presses it in, then
  lifts it, so the hold can be seen before it fires".
- Hold lengths are unchanged: `CH_PEEK_HOLD_MS` 450 and `CH_LONG_PRESS_MS` 500
  stay separate (the owner's call).

### Verification

- `src/clubhouse/ui/__tests__/toast-countdown.test.tsx`,
  `src/clubhouse/lib/__tests__/sheet-medium.test.tsx`,
  `src/clubhouse/screens/calendar/__tests__/press-in.test.tsx`,
  `src/clubhouse/screens/messages/inbox/__tests__/conv-preview.test.tsx`,
  `src/clubhouse/__tests__/settings-save-bar.test.tsx`, and the dialog, sheet,
  motion and calendar suites they touch, in jsdom.
- Not seen on a device or in a browser (code-only session: no dev server,
  browser or Simulator), so no screenshots were taken.
