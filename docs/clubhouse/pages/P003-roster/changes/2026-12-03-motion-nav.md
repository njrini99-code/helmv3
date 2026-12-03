# P003 — Changelog

## 2026-12-03 — Roster: the row's figure rides the profile's push

```text
Design package: none (owner pick MO-11 A, 2026-12-03)
PR/commit:      agent/motion-nav
Contract IDs:   31601 (CH-3601), wording
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `RosterPhoneCrh`: the row marks the figure it shows (`roster-avg`, or `roster-sg` when sorted by SG) and captures it
  as it opens the profile; the profile's `PhoneScreen` flies it (`share`) unless the profile was restored at rest.
- `RosterProfileCrh`: This season's Scoring avg and SG / round carry the same marks as the landing places.
- `useFlipRows` now lives in `lib/` (import path only).

### Verification

- `screens/roster/__tests__/row-figure-share.test.tsx`, `shell/__tests__/phone-screen-share.test.tsx`. Not checked on
  a device.
