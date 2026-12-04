# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Shared pieces from Practice's owner picks: wake lock, kept scores, useNow on return, DigitRoll's list

```text
Design package: tab-p017-practice design options PRAC-4, PRAC-5, PRAC-6, PRAC-9 (owner picks 3 Dec 2026)
PR/commit:      agent/practice-picks
Contract IDs:   none
Actions:        none
Data impact:    none (local storage on the phone only)
Held items:     none
```

### Added

- `lib/use-wake-lock.ts`: `useWakeLock(active)` holds a screen wake lock while `active`, lets it go when the page hides and takes
  it again on return; returns whether one is held. Moved out of the round's live score (P011), which now imports it.
- `lib/kept-scores.ts`: scores saved with no signal, kept in local storage keyed by user and plan, sent later and cleared on send.
  `clearAllKeptScores` runs in `sign-out.ts`, so a shared phone keeps nobody's scores after sign-out.

### Changed

- `lib/use-now.ts`: `useNow(interval, { onVisible })` can also tick the moment the page is back in view (off by default).
- `.claude/rules/clubhouse.md` and `ui/DigitRoll.tsx`: Run's times that a move of the rest of practice changed join DigitRoll's
  named figures (PRAC-9, owner 3 Dec 2026), pinned by an importer allowlist in `ui/__tests__/DigitRoll.test.tsx`.
