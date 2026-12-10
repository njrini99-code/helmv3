# P011 — Changelog

## 2026-12-10 — Rounds: the player's 30-second debrief is no longer behind a flag

```text
Design package: feature-flag removal (owner: production runs what is newest)
PR/commit: agent/flags-w2-reads
Contract IDs: none
Actions: none
Data impact: none (the same reads as before for the player's own round)
Held items: none
```

### Changed

- `round-debrief.ts`: the debrief (CoachHelm chs-30) no longer reads flag
  `coachhelm_reads_v1_copy`, which was on in production and preview and off
  only in local development. The player's own round always gets it; a coach's
  view still reads nothing and draws the recap block.

### Why

- Local `next dev` drew a different round review from production.

### Verification

- Targeted vitest (`round-debrief` loader and screen tests) and `npm run
  clubhouse:check`. Not seen in a browser.
