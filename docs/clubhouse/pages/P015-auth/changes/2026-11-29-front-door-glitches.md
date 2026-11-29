# Changelog

## 2026-11-29 — The front door holds still: home, sign in, welcome, hand-off

```text
Design package: none (owner, 29 Nov: "fix the glitchiness in the sign in on mobile and desktop. Everything from home page > sign in > to the dashboard", "The initial load too", "And the animation front to back")
PR/commit: fix/front-door-glitches
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- The welcome's course is drawn once. The stage is the welcome segment's layout (`welcome/layout.tsx`), so the
  loading-to-page swap no longer remounts it and the course no longer restarts as the welcome's words arrive. The
  segment's loading boundary draws nothing; it stays so the prefetch still reaches the stage.
- The welcome's error screen: GateError, inside the welcome's stage, draws itself on the body, outside the stage, so it
  never draws inside the course or under the stage's welcome rules.
- The painted course's loops (clouds, birds, flags, water) carry on across sign in to welcome instead of starting over:
  the second mount sets each endless animation to the age the first one had reached.
- Arriving cold on the sign in (no landing first), the course chunk loads once, not again through a Suspense fallback.
  Its still (`course-arrival.jpg`) is asked for in the document head, since an SVG image is invisible to the preload
  scanner; the landing warms it while idle.
- The fold, the paper and the phone's rising sheet paint the dashboard's own page (`--ch-page-paint`), and on a desk the
  paper's light sits where the dashboard's canvas does. A person whose sidebar is folded to the rail gets the fold at the
  rail's width.
- The phone sheet over the keyboard: the veil rides up with the window by transform (its height snapped in the first
  frame); the line over the course fades where it is (it jumped past the wordmark); the wordmark's inks change over the
  move; the keyboard's duration no longer leaks into the opening; room for the keys exists only while the sheet is up,
  with the foot hidden, so the foot never jumps; the panel is marked keyboard-aware, so the app shell's centring scroll
  no longer moves the form inside the rising sheet.
- The Sign in key is drawn lit before hydration (it is still held until then). It used to light itself on every load.
- In the App Store build, the Home link and "New here?" are never drawn: SkyScript stamps `data-ch-native` before first
  paint and auth.css hides `data-ch-web-only`; `useNativeShell` reads the shell on a client navigation's first frame.
  They used to paint and then vanish.
- The sidebar's wordmark write is asked for only when the fold hands over to the Clubhouse dashboard.

Shared part: docs/clubhouse/changes/2026-11-29-handoff-waits-for-page.md.
