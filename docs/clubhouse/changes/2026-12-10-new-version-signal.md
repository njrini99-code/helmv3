# Shared lib — Changelog

## 2026-12-10 — The new-version signal

```text
Design package: one name, one place (PR3, 2026-12-10)
PR/commit: agent/one-name-one-place
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `lib/new-version.ts`: `announceNewVersion`, `onNewVersion`, `newVersionSeen`
  over `NEW_VERSION_EVENT` (`helm:new-version`, defined in
  `lib/recovery/boot-recovery-source.ts`, which now dispatches it on
  `unsafe-work` and `budget-spent`).
