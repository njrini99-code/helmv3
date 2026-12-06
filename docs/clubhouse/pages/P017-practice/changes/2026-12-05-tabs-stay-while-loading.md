# P017 — Changelog

## 2026-12-05 — The Practice tabs stay themselves while the next tab loads

```text
Design package: none (owner: tab and toggle transitions feel like "jumpiness in the shell", 5 Dec 2026)
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     a shared practice layout that keeps the tabs mounted (as CoachHelm's SwitchFrame does) is
                the larger fix; the plan, builder and print routes share that segment
```

### Changed

- `PracticeTabs.tsx`: `held` (inert, hidden from assistive tech) and `layout` (pins a held copy to the
  desk or the phone width, so a server-rendered skeleton does not flip on hydration).
- `PracticeSkeletons.tsx`: the tabs in every Practice skeleton are the real tabs, held, at the tab the
  route is. They were a grey bar, so each tap on a tab turned the control just used into a bar and back
  when the next page landed.
- `skeleton-mirror.test.tsx`: a skeleton still holds no heading, link, button or input, except inside
  the held tabs.

### Verification

- `npm run test:file` on `screens/practice` and `screens/tournaments`: 737 pass.
- Not seen on a screen (owner's code-only rule this session). A phone look should confirm the tabs do
  not move between the tap and the landed page.
