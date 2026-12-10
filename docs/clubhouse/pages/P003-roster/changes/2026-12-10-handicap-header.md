# P003 — Changelog

## 2026-12-10 — The handicap header keeps its whole word

```text
Design package: Nick, 9 Dec 2026, "GolfHelm ultra polish (full)": readable first, text lives on a surface (DESIGN_LANGUAGE law 1)
PR/commit:      agent/golfhelm-ultra-polish (#2827)
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/roster.css`: the desk table's handicap track goes from 40 to 64px in
  all three of the table's column sets.
  - Those are the base rule and the one-status and several-status lists.
  - Before, "Handicap" ran left over the sorted "↑ Avg" and read as
    "Avg̶andicap" (audit 2026-12-10, finding 4).

### Verification

- Look r2, C 1440: `after/r2/coach_desktop_*roster*`.
