# P006 — Changelog

## 2026-12-03 — The editor opens at medium; a movable event presses in before it lifts

```text
Design package: ~/helm-audit-runs/2026-12-03-design-options/component-behaviour.json (CB-2 A, CB-5 A)
PR/commit: agent/component-picks (stacks on #2754)
Contract IDs: CTL-P006-070, CTL-P006-071 (unchanged; the footer now stays on screen at medium)
Actions: none
Data impact: none
Held items: none
```

### Changed

- `editor.tsx`: the event editor's `Modal` sets `mediumDetent`. On the phone it
  opens at medium, so the day behind stays readable above it, with Cancel and
  Publish held at the foot of the screen; dragging up or focusing the title or
  notes takes it to large. A drag down from medium past a quarter of what it
  shows asks first when there are unpublished changes (CH-6503), and goes back
  to medium if the coach keeps editing.
- `editor.tsx`: the clash line (`.ch-verify`, "Jonah is busy at this time.")
  moves from after Find a time to right under the time fields, so it stays
  inside the medium fold with the day behind it. Only its place changed (and an
  8px gap above it in `styles/calendar.css`); on a desk it now sits under When
  too.
- `day-timeline.tsx`: `chLiftAllowed(x, width, offline)` is the one rule for
  where a hold may lift (away from the 24px edges, online); `liftFor` gives it to
  `PeekLift.canLift`.
- `peek.tsx` and `styles/calendar.css` (phone): a movable event sinks on the
  shared hold-in (L4, to 0.975 from 150 ms), only where the hold will lift
  (`pressIn="lift-only"`), rises to 1.03 on the iOS curve at 450 ms, and its
  lifted shadow is a layer that fades in (composite) instead of a repainted
  `box-shadow`.
- `editor.tsx`: the blocked-time warning that came with #2753 sits with the
  clash line, under the time fields.

### Why

- Owner picks CB-2 and CB-5 (3 Dec 2026). The editor's job is comparing against
  the day; the press-in makes a hold visible before it fires.

### Verification

- `src/clubhouse/lib/__tests__/sheet-medium.test.tsx`,
  `src/clubhouse/screens/calendar/__tests__/press-in.test.tsx`,
  `src/clubhouse/__tests__/calendar-drag-touch.test.tsx`,
  `src/clubhouse/__tests__/calendar.test.tsx`.
- `calendar.test.tsx` › CB-2: the clash line is the time fields' next element.
- Not checked on a device: that the When fields and the clash line sit inside
  the medium fold on a real phone, and how the sink and lift feel.
