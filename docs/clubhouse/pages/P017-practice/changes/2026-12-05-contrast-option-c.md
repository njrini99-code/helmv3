# P017 — Changelog

## 2026-12-05 — Practice on a phone: the green runs on behind the head, and the cards stand up

```text
Design package: ~/helm-audit-runs/2026-12-05-contrast-ideas/ideas.html, option C (owner pick, 5 Dec 2026)
PR/commit:      agent/contrast-and-motion
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     category colours (option B's chips inside C) not built: no area palette exists and the
                doctrine rules out red and amber for categories; the mock's filled "New drill" key not
                added (the bar's + is the page's one primary)
```

### Changed

- `styles/practice.css` (phone only, the pages that carry the tabs: Plans, Drills, Groups,
  Templates, loaded and in waiting): the bar's frame green continues behind the large title, its
  line and the tabs, ending in 20px corners (the bar's lip radius, `--ch-radius-xl`). The title is
  the on-green plate ink, the line `--ch-on-green-2`, skeleton bars on the green
  `--ch-on-green-rule`. Below it the cards are `--ch-bg-elevated` (the lightest paper law 2
  allows; the mock's pure white is not allowed) on `--ch-elevation-raised`, and the rules
  between rows are `--ch-separator-strong`, set on the cards themselves so a sheet opened from
  the page (a `<dialog>` inside its main) keeps its own. The tabs' well is opaque (`--ch-well-bg`),
  so their labels keep their contrast on the green.
- In dark mode the band is the night frame (#08150e) on a #111512 page, close to the page; the
  raised cards carry the step there.
- `PracticeHome.tsx`: "Insights and hours" takes the shared `ch-btn--on-green` ghost on a phone.

### Why

- Owner, 5 Dec 2026 (iPhone screenshots): ivory cards on a linen of almost the same lightness,
  hairline dividers, nothing separating. Option C picked.

### Verification

- `npm run test:file` on `screens/practice/__tests__`, `styles/__tests__` and the stylesheet
  scans in `src/clubhouse/__tests__` (page colour, raw colour, depth, elevation roles, spacing,
  radius, hairlines): all pass.
- Screenshots: none taken. The owner's rule for this session is code only (no dev server or
  browser on the 16 GB laptop); the band's join under the bar and its look in dark mode are
  unverified until a phone look.
