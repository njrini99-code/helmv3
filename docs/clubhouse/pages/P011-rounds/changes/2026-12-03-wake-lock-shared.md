# Changelog

## 2026-12-03 — Rounds: the screen wake lock moves to lib

```text
Design package: tab-p017-practice design options PRAC-4 (owner pick A, 3 Dec 2026)
PR/commit: agent/practice-picks
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- Round tracking's screen wake lock (`screens/rounds/track/use-wake-lock.ts`) is now `lib/use-wake-lock.ts`, shared with
  Practice's Run. `useWakeLock(active = true)` can be switched off and returns whether a lock is held; Rounds call it as before,
  so the round's behaviour is unchanged.
