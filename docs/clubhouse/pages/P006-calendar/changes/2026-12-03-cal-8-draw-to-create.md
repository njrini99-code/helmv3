# P006 — Changelog

## 2026-12-03 — Calendar: drag down an empty stretch of the week to make an event there (CAL-8 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-8 option A, owner pick
PR/commit:      agent/calendar-picks
Contract IDs:   62001 (section 20 prose)
Actions:        none (createGolfEvent only from the editor's Publish, unchanged)
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/use-draw-create.ts`: `useDrawCreate`, a press on empty time in a day's column that travels 6px or
  more draws a window (`drawnWindow`: snapped to the quarter hour moves use, at least 15 minutes, upwards too, inside the
  grid's hours); let go, it hands the window on. A press that doesn't travel is a plain click. Escape cancels. Mouse and
  pen only; a press on an event, a class, a bar or a control is theirs.
- `views.tsx` (`TimeGrid`): `onDraw` binds it to each column and draws the dashed window with "1:00 – 2:30 PM".
- `Calendar.tsx`: a coach's desk week and day pass `onDraw`, which opens New event seeded with the day and window
  (`EditorSeed.proposal`). Players pass none.
- `editor.tsx` (minimal, beside KB-4 and CB-2): a new event takes `seed.proposal` as its window instead of the first free
  one, and a drawn window alone is not unsaved work (closing untouched asks nothing; a move's proposal still is).
- `styles/calendar.css`: `.ch-wk__draw`.

### Why

- New event opened on the first free window, usually not the slot the coach was looking at, so they changed the day and
  both times. Every calendar coaches know makes an event by dragging over empty time.

### Not built

- The drawn block showing a clash with a player's class as a moved block does, and staying drawn until the editor
  closes: the block goes as the editor opens, and the editor's own clash line (CB-2) says it.

### Verification

- `screens/calendar/__tests__/draw-to-create.test.tsx` (the window's snapping and bounds; a drag opens New event on the
  day and window with nothing written; a plain click opens nothing; Escape cancels; touch and a player's grid draw
  nothing). Every calendar test file green.
- Screenshots: none taken (code-only session, no dev server or browser). Not checked by a real pointer in a browser.
