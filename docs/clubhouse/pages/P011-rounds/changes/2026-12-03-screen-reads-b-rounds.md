# P011 — Changelog

## 2026-12-03 — Recover says when a store on the device couldn't be read

```text
Design package: none (placeholder audit, screen reads; item 12)
PR/commit: claude/ch-placeholders-screen-reads-b
Contract IDs: CH-11223, CH-11224 (new); CH-11212, CH-11314 (unchanged copy)
Actions: none
Data impact: none (reads this device's stores only; nothing is written)
Held items: none
```

### Changed

- `recover/scan.ts`: `scanDevice` answers `partial` when the recovery journal or
  the failed-submit queue couldn't be read. The old database is left out, since
  it fails on every device that never had it.
- `recover/RoundRecover.tsx`: with nothing found and a store that failed, the
  page says "One place on this device couldn’t be read" with Try again
  (CH-11223), never "Nothing to recover". With rounds found and a store that
  failed, the rounds are listed under "This list may be short" with Try again
  (CH-11224). Try again reads the device again. "Nothing to recover" (CH-11314)
  now shows only after every store that holds rounds was read in full; when no
  store could be read it is still CH-11212.

### Why

- A round kept in a store that failed is the round the player came to recover,
  so a failed read must never read as an empty device (CH-11314 shown when one
  store couldn't be read).

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `rounds-recover.test` › CH-11223, CH-11224 (with and without a failed store);
  `rounds-recover-ports.test` (each store failing alone, the old database
  failing alone, every store failing).
