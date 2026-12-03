# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Shared controls behave under a finger, a keyboard and VoiceOver

```text
Design package: none (component behaviour audit, constitution Article XVII)
PR/commit:      agent/clubhouse-component-behaviour
Contract IDs:   CH-1614, CH-1804, CH-1812, CH-1830, CH-1901 (behaviour only; no new codes)
Actions:        none
Data impact:    none
Held items:     none
```

Each behaviour was written as a spec row with its reference library (React Aria,
Radix, Floating UI, Vaul, Sonner), encoded as a jsdom test, run against the code
before the change, and fixed where it failed. Matrix:
`~/helm-audit-runs/2026-12-03-component-behaviour/MATRIX.md`.

### Changed

- `lib/gesture-rules.ts` (new): the shared numbers and drag decisions in one
  place: `CH_LONG_PRESS_MS` (500, a row's menu), `CH_PEEK_HOLD_MS` (the
  owner-set 450: a peek, a message, Send, the calendar's lift),
  `CH_LONG_PRESS_SLOP_PX`, `CH_TOAST_MIN_MS`
  (5000), the sheet close fraction and flick speed, the toast swipe and the
  switch travel, with `sheetDragCloses`, `toastSwipeDismisses` and
  `switchDragLands` as pure functions. `sheet-drag.ts`, `Toast.tsx` and
  `Switch.tsx` call them; `sheet-drag.ts` re-exports its old constant names.
- `ui/Button.tsx`: a busy key is `aria-disabled` and `aria-busy`, not `disabled`,
  so it keeps the focus and its name; a press or a form submit does nothing.
  `accessibleWhenDisabled` (Button and IconButton) and `busy` (IconButton) give
  the same focusable off state. CSS: hover and press layers skip
  `[aria-disabled='true']`; the busy look is `.ch-btn[aria-busy='true']`.
- `ui/ExportButton.tsx`: the key keeps the name "Export" while it works;
  "Exporting…" is a status beside it (`busyCode` moves there). Two presses in one
  moment build and save one file.
- `ui/Modal.tsx`: a `busy` prop holds it open (Escape, the dim, Close, a drag).
  `ui/ConfirmAction.tsx` passes it; its Cancel stays focusable.
- `lib/dialog-lifetime.ts`: `useBackdropDismiss`. A tap on the dim closes a
  dialog only when it began there. `Modal`, `FormSheet`/`ListSheet`,
  `ActionSheet` and the press peek use it, so a selection dragged out of a field
  and let go over the dim leaves the sheet open.
- `ui/FormSheet.tsx`: Save while saving, and an action sheet's choice while it
  runs, are `aria-disabled` (focus kept), not `disabled`.
- `ui/Peek.tsx`: the press peek has a Close that VoiceOver and the keyboard reach
  (shown when focused). `PEEK_HOLD_MS` is `CH_PEEK_HOLD_MS` (still 450 ms).
- `ui/Toast.tsx`: a confirmation stays at least 5 seconds (was 2.4; the Messages
  pill 1.7). Its clock also waits while the page is hidden. The stack is a
  labelled "Notifications" region, not a live region around live regions, and
  Alt+T takes focus to the newest toast. Closing one from the keyboard moves focus
  to the next toast, then back to where it was.
- `ui/Menu.tsx`: the arrows, Home and End step over disabled rows, and the Tab
  stop is the first row that can be picked.
- `ui/ContextMenu.tsx`: `CTX_HOLD_MS` is `CH_LONG_PRESS_MS` (still 500 ms).
- `ui/Segmented.tsx`: `panel` makes a switch that swaps a view a tab list
  (`role="tab"`, `aria-selected`, `aria-controls`, Home and End). Without it,
  it is a radio group as before.
- `ui/Checkbox.tsx`: `indeterminate` (read as mixed, drawn as a dash).
- `ui/Stepper.tsx`: + and − at the end of the range stay focusable.

### Why

- Constitution Article XVII (1 Dec 2026): shared components behave like the
  best component libraries. The audit's tests failed on the code before this
  change for each item above (29 of 79 rows; matrix).
- The toast's 2.4 seconds came from the 15 Nov motion spec
  (`2026-11-15-overlays-and-phone-audit.md`); the read-time floor of "at least 5 s"
  (TEST-METHOD 2026-12-03, after React Aria) replaces it, and also the motion train's 3.5 s card and 3 s Messages pill
  (#2729), which landed first (merge of main, 3 Dec 2026). The holds were bare
  numbers in three files (500 ms on rows, 450 ms on the peek and a message);
  they now read named constants in `lib/gesture-rules.ts`. The motion audit's B7
  (#2729) made them one long press of 450 ms, which settles this audit's open
  question Q2: rows now wait 450 ms too.

### Verification

- New: `ui/__tests__/behaviour-{busy,dialogs,toast,menus,choices,axe}.test.tsx`,
  `lib/__tests__/gesture-rules.test.ts`, `shell/__tests__/live-regions.test.tsx`
  (104 tests; 29 rows failed before, all pass after).
- Existing tests whose contract changed cite the audit: busy keys now assert
  `aria-disabled` (about 25 tests), the toast's 5 seconds (`toast-timers`,
  `motion-physics`), the stack's region (`shell.test.tsx` CH-1804, CH-1812), the
  hold's constant (`class-awareness-messages`), and a dim tap that begins on the dim
  (`peek.test.tsx`).
- Engine: jsdom only. Feel, timing and VoiceOver are unconfirmed in real Safari
  and on the iPhone.
