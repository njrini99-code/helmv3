# The hand-off curtain waits for the page, and keys held for hydration look ready

## 2026-11-29 — Front door glitch pass, the shared pieces

```text
Design package: none (owner, 29 Nov: "fix the glitchiness in the sign in on mobile and desktop. Everything from home page > sign in > to the dashboard")
PR/commit: fix/front-door-glitches
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `lib/handoff.ts`: the curtain lifts once the route skeleton has been replaced by the dashboard (capped at 1.5s), not
  onto the skeleton; the rise animates the real page's sections and skips hidden layout variants; the curtain paints
  `--ch-page-paint`, sits inside the safe areas and starts at the rail's width for a folded sidebar.
- `styles/ui.css`: a key held only until hydration (`data-ch-prehydrate`) is drawn as it will be, not faded or unlit.

### Why

Each of these changed what was on screen after the first frame of the hand-off or the sign in: the dashboard skeleton
showed through the lifting curtain, the page brightened under it, and the Sign in key lit itself at hydration.
