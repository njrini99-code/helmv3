# P001-shell — Changelog

## 2026-12-03 — Home's first paint no longer waits on other pages' stylesheets

```text
Design package: none (first-load performance fix, iPhone)
PR/commit: agent/home-first-load-css
Contract IDs: none new (CH-1823, CH-1824 and GAP-S-19's alias wait unchanged)
Actions: none
Data impact: none (no migration, no loader change)
Held items: none
```

### Changed

- `shell/AliasSkeleton.tsx` (new): the skeletons an old address waits on
  moved here from `NotRebuilt.tsx`, which now loads them through
  `next/dynamic`, with the shell's plain page skeleton while the chunk loads.
- `shell/DiscardRoundModal.tsx` (new): the Resume bar's discard question
  moved here from `Dock.tsx`. The dock loads it through `next/dynamic`
  (client only) and mounts it once the page has loaded and the thread is
  idle, or on the first touch or focus of the X.
- `shell/__tests__/home-first-load-css.test.ts` (new) walks the dashboard
  layout's static imports and fails if they reach a stylesheet another page
  owns (ownership as the changelog gate reads it). It fails on the old code
  with the eight sheets below. `shell-dock.test.tsx` covers the X opening the
  question; `alias-wait.test.tsx` draws the skeleton through the dynamic load.

### Why

On 2 Dec 2026 a Guilford College player waited about 10 s for Clubhouse Home
in the iPhone app; the coach saw 5 to 7.5 s on 26 Nov. Sentry put the app's
median first paint at 4.2 s, against 2.6 s on iPhone Safari and 1.3 s on
desktop Chrome.

Next puts every stylesheet a layout's static imports reach into that layout's
CSS, and WebKit paints nothing, and runs no script, until each one has loaded,
a few at a time. The alias skeletons and the discard question imported
Stats' (`stats.css`, `stats-redesign.css`), Settings', Qualifiers',
CoachHelm's (`coachhelm.css`, `-file`, `-team`) and round entry's
(`rounds-track.css`) sheets, about 485 KB, so every dashboard first load,
Home's included, waited on pages it never shows. The layout now reaches only
the shell's, Home's and the shared sheets.

### Verification

- `home-first-load-css.test.ts`: red on main, green here.
- Expected effect, to confirm in Sentry after release: about 1.5 to 2.3 s off
  a cold first load in the app.
