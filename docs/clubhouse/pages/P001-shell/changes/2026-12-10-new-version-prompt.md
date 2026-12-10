# Shell — Changelog

## 2026-12-10 — "A new version of GolfHelm is ready"

```text
Design package: one name, one place (PR3, 2026-12-10)
PR/commit: agent/one-name-one-place
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `NewVersionPrompt` (in the frame, inside the toast stack) shows one toast with
  Reload when a new service worker installs (OfflineSync now passes
  `onUpdateAvailable` and asks the worker again on return to view, at most every
  30 min) or when the boot coordinator declines to reload over work after a
  stale chunk or action (`helm:new-version`). It never reloads by itself.
