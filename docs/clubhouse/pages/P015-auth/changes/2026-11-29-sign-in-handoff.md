# Changelog

## 2026-11-29 — Sign in → welcome: the panel finishes leaving before the welcome takes over

```text
Design package: none (owner, 29 Nov: "after you put in the password and click sign in, that motion is choppy and awful", mobile and desktop; "make sure it's definitely fixed")
PR/commit: this branch (claude/modest-goldberg-oizlpr), after #2682
Contract IDs: CH-15601 (the sign-in landing), CH-15902 (where a sign-in goes)
Actions: none
Data impact: none
Held items: none
```

### Changed

- The welcome used to be asked for 430 ms into the 720 ms opening (760 ms on a phone). The route swap then took the
  form's panel off the screen mid-slide (a cut: WebKit, the panel at x 892 one frame and gone the next; Chromium, the
  panel's slide never reached its end), and the welcome's mount, its route and a second course, landed inside the
  motion. Now sign in waits for the panel's own slide to end (`openingDone`, a 900 ms cap if it never reports), so the
  panel always leaves the whole way and the swap lands on a still frame: the course at rest, full frame, which is the
  welcome's own first frame (same position and zoom either side of the swap, desk and phone).
- The welcome is fetched the moment the sign-in lands, alongside the opening: the exact address (`?next=` and all; the
  prefetch on mount asks for a bare `/golf/welcome`, signed out, which never matched the push) and in full, greeting
  included (the welcome only reads). So waiting for the slide costs no round trip, and the greeting arrives with the
  stage instead of streaming in later over a course that is already moving (the video showed the greeting and its scrim
  appear in one frame while the ball was in flight).

### Why

- Owner, 29 Nov: the motion after Sign in "is choppy and awful", mobile and desktop.

### Verification

- WebKit 27.2 (tier W), dev preview (`/clubhouse-preview/auth?screen=signin&go=1`), 1440×900 and the iPhone 17 Pro
  preset, per-frame geometry: desk, the panel goes 892 → 1435 → 1440 (off the screen) before the URL changes; phone, the
  sheet goes 286 → 697 (below the 681 pt fold) before it does; the course's position, zoom and pines are the same in the
  last sign-in frame and the first welcome frame. Before: the panel was removed on screen.
- Chromium (tier C), Long Animation Frames: before, the welcome's heavy frames (render 24 and 48 ms) fell inside the
  opening and the panel's transition never ended; after, the transition ends, then the welcome mounts.
- A real sign in, end to end: a production build against a local Supabase stack (a throwaway coach on a local team),
  the form typed and Sign in pressed, through the welcome to the dashboard. Chromium (tier C), Long Animation Frames
  from the opening to the swap, two runs each: on main the heaviest frame (script 82 to 107 ms, blocking 34 to 40 ms,
  the welcome's build) fell 370 to 470 ms into the 720 ms opening and the route swapped about 450 ms in; on this
  branch every frame inside the opening ran 13 ms of script or less, and that frame fell after the slide, with the swap
  (about 840 ms in). WebKit (tier W), the same sign in: the greeting follows the welcome's stage by 85 to 250 ms on
  both branches here, so the full prefetch shows no measurable gain on the greeting in this container (local server,
  no network latency); it still removes the round trip the swap at the end of the slide would otherwise wait for.
- Tests: `auth.test.tsx` (the exact welcome address is fetched in full as the sign-in lands; nothing is pushed at 430 ms;
  the push follows the panel's transitionend; the cap pushes anyway). The first fails on the old code.
- Not measured: frame rate. This container renders without a GPU (the 720 ms slide gets one or two frames here), so the feel needs the iPhone (tier D, `scripts/phone/`) and Safari on a Mac (tier S).
