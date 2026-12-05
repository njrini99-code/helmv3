# P016 — Changelog

## 2026-12-05 — The Events, Compare and History switch stays itself while the next view loads

```text
Design package: none (owner: tab and toggle transitions feel like "jumpiness in the shell", 5 Dec 2026)
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     the live round's R1, R2 switch: its loading state cannot know how many rounds the event has,
                so it is not drawn; a shared tournaments layout would keep both switches mounted
```

### Changed

- `parts.tsx`: `TourViewSwitch` takes `held` (inert, hidden from assistive tech). `TourLoading` draws it,
  held, in the head's actions slot (a phone: under the title, a desk: at the head's right) for Events,
  Compare and History, at the view the address names.
- `TournamentsLoading.tsx`, `TournamentsHome.tsx`, `Compare.tsx`: the 40/44 px grey bar that stood in
  for the switch under the head is gone. History keeps its bar: that one stands for the trend's lens
  control, which is a different control.
- `__tests__/loading-switch.test.tsx`: the three views draw the held switch with their own view
  selected, and the other views draw none.

### Why

- Each of the three views is its own route with the switch drawn inside the page, so a tap replaced the
  control just used with a grey bar and brought it back when the page landed.

### Verification

- `npm run test:file` on `screens/practice` and `screens/tournaments`: 737 pass. `tsgo --noEmit`: clean.
- Not seen on a screen (owner's code-only rule this session).
