# Shared ui — Changelog

## 2026-12-10 — Avatar initials, the ghost key's ink, Segmented ids

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `ui/Avatar.tsx`: the initials are drawn from `data-mark` by CSS, so a
  control's name holds only its words (axe label-content-name-mismatch on every
  coin). Tests that read the initials read the attribute.
- `ui.css`: a ghost key's ink is `--ch-green-700` (was 600), for contrast at
  rest; hover was already 700.
- `ui/Segmented.tsx`: an option can carry an `id`, so a tab list's panel can be
  labelled by its tab.
- `playwright.clubhouse.config.ts`: the UI check's server runs with
  `HELM_REACT_GRAB=0`, so the dev toolbar is not on the page axe reads.
  `scripts/clubhouse/a11y.mjs`: two tap selectors fixed; a failed tap says why.

### Why

- The CI Clubhouse UI check failed on every screen: the react-grab toolbar's
  target size and coins' names.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
