# Changelog

## 2026-11-29 — Arriving at sign in from the landing page, and the phone footer back on the screen

```text
Design package: none (owner, 29 Nov: "the sign in page is even worse now"; "the initial frame when clicking login on the home page is awful, it has to like resize"; mobile and desktop)
PR/commit: this branch (claude/modest-goldberg-oizlpr), after #2679 and #2681
Contract IDs: CH-15601 (first paint and the sign-in landing)
Actions: none
Data impact: none
Held items: none
```

### Changed

- Landing page → Log in, tapped before the landing's prefetch of the sign in had landed: the first loading screen Next
  meets on that way is `/golf`'s, which drew the dashboard's shell skeleton (sidebar, top bar, blocks) for most of a
  second and then cut to the sign in (WebKit, live site, a desk: 0.8 s of the skeleton). On the front door's paths
  (sign in, sign up, forgot and reset password, the demo) that boundary now draws the sign-in room, as each route's own
  loading screen does, so the page that appears first is the page you are going to; everywhere else under `/golf` the
  dashboard's skeleton stays (`AuthRouteLoading.tsx`, `golf/loading.tsx`). The rooms' words live in one table
  (`auth-rooms.ts`) that the route loading screens read too, so the two can never draw different rooms.
- Phone footer: #2679 and #2681 spaced the footer out (32 px above it and between its rows) so no two 44 px tap areas
  touched. In Safari's visible area (681 pt on an iPhone 17 Pro with its toolbars) that pushed Privacy · Terms and the
  Helm Sports Labs line off the screen and made the sign-in sheet scroll 79 to 121 pt on every iPhone. The footer is
  compact again (16 px above it, 8 px between rows), and where "Create an account" and the legal links meet, the legal
  links keep their own 44 px on top, as before #2679 (`auth.css`).

### Why

- Owner, 29 Nov, after #2679 was deployed: "the sign in page is even worse now", and the first frame after Log in on
  the landing page "has to like resize", mobile and desktop.

### Verification

- WebKit 27.2 (tier W), production build and the dev server, 1440×900 and the iPhone 17 Pro preset: a Log in tap from
  the landing page draws the sign-in room or the sign in, never the dashboard's skeleton (a per-frame probe of the
  document from the tap to the form).
- Tests: `screens/auth/__tests__/auth-route-loading.test.tsx` (every front-door path draws the room, every other path
  the skeleton); the CSS ratchets (`target-size-css`, `spacing-scale`, `look-feel-pass-css`) and the auth tests pass.
- Not measured here: frame rate. This container renders without a GPU, so its frame times are not evidence; the
  sign-in → welcome motion still needs a trace on the iPhone (tier D, `scripts/phone/`).
