# P008 — Changelog

## 2026-12-03 — Settings: requests leave in place, the course location flashes Saved, the motion lab row

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `Golf.tsx`, `Staff.tsx`, `phone/GolfPhone.tsx`, `phone/StaffPhone.tsx`, `parts.tsx`: join and staff requests run through `ListPresence`; the settings `Row` is a `PresenceRow`.
- `course-location.tsx`: a saved location shows a check and Saved on its key for 1.2 s (`Button done`, W1) in place of the routine toast; a clear and every failure still speak.
- `motion-lab.ts`, `Preferences.tsx`, `phone/PreferencesPhone.tsx`: 'Gesture curve (testing)' (Auto, Spring, iOS curve) writes `localStorage['ch-motion-settle']` for `chSettleMode`. Hidden unless the device opts in: open `/golf/dashboard/settings?section=preferences&chMotionLab=1` once (`&chMotionLab=0` hides it), or a device that already set `?chSettle=` shows it.
- `phone/Reorder.tsx`: the priority rows travel on the iOS curve (F7).
- Round 2 (W1): the inline save bar's key turns to a check and "Saved" when the save lands (Button `done`, opacity crossfade), and holds the bar 1.8 s; Discard leaves, and the status line no longer repeats Saved. Every SaveBar card (Profile, Team, Golf, the password and email cards) gets it.

### Why

- Motion audit 2026-12-03 (lane 4: F3 / L1, W1, task 11, F7).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
