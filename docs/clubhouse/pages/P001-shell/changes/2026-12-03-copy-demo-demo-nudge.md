# P001-shell — Changelog

## 2026-12-03 — The demo's pricing nudge is the demo coach's alone

```text
Design package: none (Clubhouse placeholder sweep, 3 Dec 2026, item 32)
PR/commit:      claude/ch-placeholders-copy-demo
Contract IDs:   none new
Actions:        none
Data impact:    none (reads the signed-in user the layout already has)
Held items:     none
```

### Changed

- `ClubhouseFrame` mounts `DemoPricingNudge` only when `shell.demo` is true. For any other account it ends the tab's
  demo tour instead (`endDemoTour`, which removes the `golf_demo_tour` session flag).
- `ChShellData` gains `demo?: boolean`. The dashboard layout (`src/app/golf/(dashboard)/layout.tsx`, owned by no page)
  sets it for the shared demo coach, as the middleware tells that account: `user_metadata.is_demo` from the demo gate,
  else the demo email (`isDemoCoachEmail`). It reads the request's cached auth user (`getGolfAuthUser`).
- `src/components/demo/DemoPricingNudge.tsx` exports `endDemoTour` and says who mounts it; `arm-nudge.ts` notes that
  the session gate is the mount's. The arming rules and the `/golf/demo` pages are unchanged.

### Why

The nudge armed from `?demo=1` alone, a link anyone can open, and from a session flag nothing cleared, so a real coach
who had opened a demo link in the same tab got a pricing toast in their own program.

### Verification

- `shell.test` › Shell · demo pricing nudge: a real account on a demo link, with a tour flag left in the tab, gets no
  nudge after eight taps and the flag is gone; the demo coach's session still arms it from the link and eight taps
  fire it.
- `dashboard-layout-onboarding-retry.test`: the layout marks the demo gate's session and the demo email, and never a
  real account.
- Screenshots: none taken (no local build); behavior covered by unit tests.
