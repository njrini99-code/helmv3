# Clubhouse (cross-page) — Changelog

## 2026-11-29 — The nightly pixel render has room for a slow runner

```text
Design package: none
PR/commit:      agent/pixel-baseline-time
Contract IDs:   none new
Actions:        none new
Data impact:    none
Held items:     none
```

### Changed

- Clubhouse quality workflow: the nightly "Render pixel baselines" step and
  the PR "Pixel comparison against main" step each have 45 minutes instead
  of 25. Both draw the same 144 gate screens on one worker.

### Why

- The 29 Nov nightly on main passed the smoke, the presentation gate and the
  motion gate, then failed when the pixel render ran out of time at screen
  127 of 144. The render took 18.6 minutes on 28 Nov; on 29 Nov every step
  in that job took about 1.5 times as long on a slower runner, while the UI
  check job beside it took its usual 16 minutes. 25 minutes left no room.
- No nightly on main has finished green yet, and a PR run compares only
  against a green nightly, so the pixel comparison has not run on any PR.

### Verification

- The change is to step timeouts only; it shows on the first nightly after
  merge.
