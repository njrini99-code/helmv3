# P011 — Changelog

## 2026-12-03 — Team rounds' Live now band says a failed live read failed

```text
Design package: none
PR/commit: claude/ch-placeholders-home-reads
Contract IDs: none on P011 (the card's state is P002's 20627, CH-2222)
Actions: none
Data impact: none
Held items: none
```

### Changed

- The Live now band (Home's LiveNowCard, `variant="band"`) no longer draws nothing when the live read failed with no lane
  to show: it says "Live rounds didn’t load" with Try again (CH-2222). Lanes already on screen stay, with "Can’t refresh
  right now" (CH-16604). A qualifier's On the course (`variant="qualifier"`) does the same.
- `routes/team-rounds.tsx` and `screens/rounds/TeamRounds.tsx`: comments only, saying so.

### Why

- Placeholder audit 2026-12-03 (home-reads item 4): no card is the band's "nobody on the course", so a failed read drawn
  as no card told the coach nobody was out.

### Verification

- `home-live-now.test.tsx` covers the band and qualifier variants on a failed read.
- Screenshots: none taken (no local build); behavior covered by unit tests.
