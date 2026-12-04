# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Names: chip names that tell two people with the same first name apart

```text
Design package: CONS-17 (one name module)
PR/commit:      agent/practice-bugs
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Added

- `chipNames` in `src/clubhouse/lib/names.ts`: for a row of chips, each person's first name, the short name ("Jake M.") where
  two first names are the same, and the full name where even the short names are. Built on `firstName` and `shortName`. First
  used by Practice's Run score chips (P017, tab scout 2026-12-03).
