# P008 — Changelog

## 2026-12-03 — The Save key turns into its own check

```text
Design package: ~/helm-audit-runs/2026-12-03-design-options/component-behaviour.json (CB-3 A)
PR/commit: agent/component-picks (stacks on #2754)
Contract IDs: CTL-P008-050 (unchanged)
Actions: none
Data impact: none
Held items: none
```

### Changed

- `parts.tsx` (`SaveBar`): when a save lands, the same Save key shows a check
  and "Saved" for the flash, at the same width, and does nothing if pressed; a
  hidden status says "Saved" once. Discard steps aside while it does. While
  saving, the key keeps its label and is named "Saving…". A failed save never
  shows the check.

### Why

- Owner pick CB-3 (3 Dec 2026): the confirmation lands where the finger is.

### Verification

- `src/clubhouse/__tests__/settings-save-bar.test.tsx`,
  `src/clubhouse/__tests__/settings.test.tsx`.
- Not checked on a device.
