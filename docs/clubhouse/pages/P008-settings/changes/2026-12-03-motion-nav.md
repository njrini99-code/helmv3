# P008 — Changelog

## 2026-12-03 — Phone Settings: sections push and pop like every drill-in

```text
Design package: none (owner pick MO-12 A, 2026-12-03)
PR/commit:      agent/motion-nav
Contract IDs:   81609 (CH-8609), wording
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `SettingsPhone`: a section comes in from the right over 520 ms on the iOS curve as the list draws back 30% under the
  push's dim (`SETTINGS_PUSH`, `SETTINGS_DIM`, `CH_PUSH_TWEEN`); Back pops it over 312 ms (`CH_POP_TWEEN`). Reduce
  Motion crossfades over 180 ms; Animations off and a pop iOS already drew swap at once. Was a 260 ms slide over a
  list that faded.
- `styles/settings.css`: the page holds its height while moving (`--ch-setm-hold`), the pushed section has the
  workspace ground behind it, and the dim is the push's own veil.

### Verification

- `screens/settings/__tests__/settings-push.test.tsx`. Not checked on a device.
