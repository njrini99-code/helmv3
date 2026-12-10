# Clubhouse shared — Changelog

## 2026-12-10 — Readable first: the eyebrow ink reaches 7:1 on the paint

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first; 7:1 the aim for phone body text and figures
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     owner sign-off on the pinned value change below
```

### Why

- The time-of-day contrast pass of 10 Dec measured every run of text left on the
  page paint.
  - Coach phone was measured at dawn and noon in light, and at night in dark.
  - The other three sets were measured at golden hour.
  - Tool: `tools/tod-contrast.mjs` in the run folder.
- The line above a title (the team and season, the date, "Since August 1") is
  drawn in `--ch-ledger-eyebrow`. It measured 6.24–6.51:1 on the light paint:
  above the 4.5 floor, under the 7:1 phone target.
- From the tokens, its worst point (the linen plus the golden paper tint)
  computes to 5.84.

### Changed

- `styles/tokens.css`: `--ch-ledger-eyebrow` (light) goes from `#5f5230` to
  `#4f4426`. It is the same brass hue, one step deeper.
  - It computes to 7.31:1 at the paint's warmest point, 7.49 on the linen and
    8.97 on a card.
  - The dark value `#c9b88a` (9.2 on the dark workspace) and the Increase
    Contrast mapping (`--ch-text-secondary`) are unchanged.
- `__tests__/shell-reach-css.test.ts`: the pinned value moves with it (F-0035's
  pin). `contrast-tokens.test.ts` floors (4.5:1, Lc 60) still hold.

### Verification

- `shell-reach-css`, `contrast-tokens` and `page-colour` tests: 68 passed.
- `design-language.mjs --check`: the tables match. The eyebrow ink is not in the
  generated tables.
- Measured after the change on the live pages: see the audit's polish log
  (`docs/clubhouse/CLUBHOUSE_AUDIT_2026-12-10.md`).
