# Changelog

## 2026-11-29 — Front door audit: the keyboard on a first load, Back in sign-up, the reset form on a direct load, tap areas, the idle spinner

```text
Design package: none (owner, 29 Nov: audit sign in, sign up and onboarding end to end, phone and desktop, and make it better)
PR/commit: this branch (claude/modest-goldberg-oizlpr), on top of #2678
Contract IDs: CH-15920 (the reset view), CH-15904 (the ?message notice), CH-15607 (the key's two labels), CH-15620 (a question)
Actions: none
Data impact: none
Held items: none
```

### Changed

- Phone, a field tapped before the page hydrated (sign in, the reset form and every gate form): the sheet now rises
  for it as the page hydrates. Its focus event went by before anything listened, so the sheet stayed down for good
  while the keyboard came up over Password and Sign in (`use-keyboard-lift.ts`).
- Phone, the course's first mount landing in the first tap: it froze the sheet's rise for a beat and the sheet then
  jumped the rest of the way (Chromium, CPU at a quarter: frames of 570 to 860ms and 101 to 229px jumps). A field that
  takes focus before the course's code has arrived now holds the course until the sheet has settled and the browser
  is idle; the still stays meanwhile, the same picture. Same trace after: about 210ms (the chunk's own parse) and 45
  to 76px, and the course never mounts in the rise (`SceneMount.tsx`).
- Sign up: the browser's Back and the phone's back swipe step one question, as the Back link does. Every
  question used to share the page's one history entry, so Back left sign-up with the answers behind it. Each
  move forward pushes an entry for the same address; Back pops it; the account is never crossed (a pop there
  is pushed again and the page stays). The Back link goes through history while the flow has entries, so the
  two never disagree (`screens/onboard/flow.ts`).
- Sign in, `?view=forgot` opened straight (a reload, a link): the reset form is where the page starts, drawn in
  place. It used to play the slide and move focus to the email field as if tapped; on a phone that lifted the
  sheet over the whole course with no keyboard (iOS opens none for focus without a tap) and shifted the layout
  (CLS 0.22, now 0). Tapping "Forgot password?" still slides and focuses (`auth-view.ts`, `SignIn.tsx`).
- Sign in, a `?message=` notice (password reset, signed out, session expired): it can only be read after
  hydration, and it pushed the fields down in one jump. What it moves now slides there over the base beat on the
  iOS curve and the notice fades in (`SignInForm.tsx`).
- Phone tap areas: "Create an account" measured 27px tall under Privacy · Terms, and "Sign out" on Waiting for
  approval 37px under the footer's link. The footer's rows sit 44px apart, centre to centre, and the footer keeps
  28px above it, so every one is 44px (`auth.css`).
- The primary key's hidden spinner turned every frame at rest on sign in, the reset form and every gate form,
  under a course already animating. It now turns only while the key is in flight (`auth.css`).
- The join-code key is drawn lit while it waits for hydration (`GateKey` `prehydrate`), as Sign in's is: drawn
  off, it lit itself up a moment after the page appeared.

### Why

- Owner, 29 Nov: "audit the entire sign in, sign up, and onboarding process from start to finish … UI, UX and
  logic and motion and everything else", phone and desktop. #2678's own "Not fixed yet" list named the reset
  view's glide on load, the notice popping in and the join-code key.

### Verification

- Chromium (tier C) at 402×874 (touch) and 1440×900 over every preview state of sign in, the welcome, the gate
  screens and sign up (35 states each): no horizontal overflow and no console errors in any. Tap areas probed with
  `elementFromPoint`, not the drawn box. WebKit is not installed in this container, so no W-tier pass ran.
- Tests: `screens/auth/__tests__/keyboard-first-load.test.tsx` (both fail on the old code); `auth-forgot.test.tsx` (a direct load takes no focus and draws one view; fails on the old code),
  `screens/onboard/__tests__/history-back.test.tsx` (Back steps one question and never crosses the account;
  fails on the old code); every auth, onboarding and gate test and the sign-up, join, staff-invite, login and onboarding server-action tests
  pass (56 files, 554 tests).
