# Clubhouse (cross-page) — Changelog

## 2026-12-05 — Sign-in's hand-off lands on the dashboard's corners; the browser's Back lifts the dim

```text
Design package: none (owner, 5 Dec 2026: "the page transitions are sloppy; the mobile sign-in motion is sloppy")
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     timings untouched (no device in this session to judge them)
```

### Changed

- `lib/handoff.ts`, the curtain between the welcome and the dashboard on a phone: its parchment sheet's top corners
  are the bar's lip (`--ch-radius-xl`, 20px, shell.css `.ch-topbar::after`), the dashboard's own. They were 16px, so
  the corners stepped as the curtain lifted onto the page.
- `styles/auth.css`: the fold's rising sheet (`.ch-au-rise`) takes the same 20px lip, for the same reason.
- `lib/nav-motion.ts` `playPop`, a phone Back from the browser's own toolbar: the page uncovered comes back from the
  push's dim (`--ch-push-dim`) to none over the pop, as a tapped Back's does (`use-route-swipe.ts` `popOff`). It went
  from dimmed to clear in one frame. A veil over the page and under the copy (`popVeil`), opacity only.

### Why

- Owner, 5 Dec 2026: sign-in and page transitions on a phone read as sloppy. These were the seams the code shows.

### Verification

- `__tests__/handoff.test.tsx`: the phone curtain's sheet corners are 20px.
- The Clubhouse motion, navigation and auth tests (37 files) pass.
- Not seen: no browser or device in this session (owner's rule). The corners and the veil need a phone look (tier D)
  or the Simulator (tier S).
- Left as found: the curtain's bar is the flat frame (#0a331f) and Home's phone bar is `--ch-green-800` under the light,
  a one-step change in the bar's green as the curtain lifts. The push, a tapped Back, the edge swipe and the section
  switch are untouched: nothing in their code was wrong on reading, and a timing change needs the phone.
