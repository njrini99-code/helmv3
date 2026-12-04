# P001-shell — Changelog

## 2026-12-03 — Shell motion: bell reversal, 312 ms Back, sheets, banner, haptics

```text
Design package: none (motion audit 2026-12-03, lane 2: phone shell, navigation and sheets)
PR/commit:      agent/motion-l2
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     B3 interruption probe (e2e/clubhouse-gate/interrupt.ts) not run: needs a dev server
```

### Changed

- Bell (`shell/Bell.tsx`, `lib/sheet-drag.ts` `chLiveY`): a close caught mid-rise starts
  from the drop's live offset, not fully open (the 7–8 px pop), and no longer waits two
  painted frames; a drop at rest never animates; veil and drop rest out of the render tree
  and carry `will-change` only while they can move. `BellStacks` draws its edges and empty
  state in place on first render. `.ch-bellp__body` contains its overscroll.
- Navigation (`lib/nav-motion.ts` `chPopTiming`, `shell/phone-chrome.tsx` `CH_POP_TWEEN`):
  a tapped Back, the browser's Back, a PhoneScreen's exit, the screen it uncovers, the page
  beneath and its dim pop over 312 ms on the iOS curve; the push stays 520 ms. A released
  back swipe hands its speed to the finish (`swipeFinish(left, { speed, width })`), never
  longer than the share of 520 ms, never under 182 ms.
- Sheets (`lib/dialog-lifetime.ts`, `lib/sheet-drag.ts`): a tapped close leaves on ease-out
  with the dim on the same curve; a release and a thrown exit settle on `chSpringCurve`'s
  compositor curve, set inside `pointerup`.
- Offline banner (`shell/OfflineBanner.tsx`): an overlay hung from a zero-height sticky
  anchor, `translateY(-100%)` to 0 over 260 ms on the iOS curve, out over 180 ms on ease-out;
  no haptic on a network drop.
- `shell/NavPlate.tsx`: a 180 ms fade on the new row under Reduce Motion.
- Pull to refresh: 60 px trigger, 120 px most, one `press` haptic, home over 280 ms on the
  iOS curve on the compositor, never inside a form, field or dialog. Dock: Resume and the
  discard × are silent; a confirmed discard is the warning.
- `src/lib/golf/theme.ts`: no theme dissolve while a route transition is in flight.
- `chAfterArrival`: idle prefetches, the warm inbox and the Bell's preload wait for an
  arriving page to land.
- Brand entrance: done within 1.2 s on the iOS curve, no overshoot, no mask animation.

### Why

Motion audit 2026-12-03 (owner: "smooth and buttery… intentional and alive").
