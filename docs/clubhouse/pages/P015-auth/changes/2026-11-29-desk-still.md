# Changelog

## 2026-11-29 — The course still matches the course again, desk and phone

```text
Design package: none (owner, 29 Nov: the first frame of sign in "has to like resize"; "make sure it's definitely fixed")
PR/commit: this branch (claude/modest-goldberg-oizlpr), after #2682
Contract IDs: CH-15601 (first paint), CH-15907 (the form before the course)
Actions: none
Data impact: none
Held items: none
```

### Changed

- A cold sign in (the page opened straight: a bookmark, a reload, the app, after signing out) draws a still of the
  course until the painted course's chunk arrives, then fades the course in over it. The still had drifted from the
  course: on a desk the clubhouse narrower and further right, the pond and bunkers smaller, the pine's limbs and the
  bough elsewhere; on a phone the trees shorter and the pine missing. So as the course faded in, the whole picture
  seemed to grow and shift.
- The still is now the current course, in layers. The desk draws `course-arrival-wide.jpg` (the course at 1440×900, no
  trees); the phone draws `course-arrival.jpg`, whose phone crop (x 650 to 1410) is now the current course too. Over
  either, the pine (`course-pine.webp`) and, on a desk, the bough (`course-bough.webp`) sit in their own boxes, placed by
  the course's own rules (fixed to the window, riding the same insets; the phone's pine a third of its width off the
  edge), so they land where the course draws its trees at any size. Each picture is preloaded only on the screens that
  draw it (`media`), and the landing warms the still its screen draws (`stillForScreen`).
- From the landing page the still never shows: the landing fetches the course while idle, and the sign in draws it on
  its first frame (WebKit, a tap 0 ms and 5 s after the landing loaded, desk and phone).

### Why

- Owner, 29 Nov, mobile and desktop: the sign in's first frame "has to like resize".

### Verification

- WebKit 27.2 (tier W), production build, 10:00, the still against the painted course in the same box, mean absolute
  difference of 255: desk 1440×900 16.1 → 3.4, 1280×800 21.8 → 3.5, 1536×864 19.6 → 3.4, 1920×1080 19.6 → 3.4 (what is
  left is cloud drift and grain); phone (iPhone 17 Pro) in the PR.
- Tests: `auth-scene.test.tsx` and every auth test pass.
