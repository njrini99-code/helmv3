# P001 — Changelog

## 2026-12-10 — Release flags removed

```text
Design package: none (owner, 10 Dec 2026: remove the feature flags that are on in production)
PR/commit:      agent/flags-w1-clubhouse
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- **Tournaments is always in the nav** for both roles (Practice, then
  Tournaments), in the sidebar, the phone strip, the command palette and the
  shortcuts; `ChNavFeatures` and the `features` argument are gone.
- **The signal pipe is always on.** `clubhouse_signals` was on in production:
  `GateSignals` takes no `enabled` prop, the frame always sends, and
  `/api/ch/signal` always stores.
- **Class awareness has no context.** `ClassAwareness` and
  `useClassAwareness` are gone; the bell's held row and the frame read the
  class day directly.

### Verification

- Targeted unit tests for the files named above pass; eslint on the changed files.
