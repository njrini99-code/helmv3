# P008 — Changelog

## 2026-12-10 — Settings: the team's own season; placeholders say "e.g."

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `data/settings.ts` and `model.ts`: `seasonLabel` is the team's season on the
  team's clock (`currentSeasonLabel`), and the head's eyebrow says it once the
  team loads (data bug 4: it was a fixed year).
- `Golf.tsx`, `GolfPhone.tsx`, `Team.tsx`, `TeamPhone.tsx`: example values in
  empty fields read "e.g. 4.8", "e.g. ACC" and so on, so they no longer look
  like saved data (data bug 5). The team code stays as it is.

### Why

- Data bugs 4 and 5 from the audit.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
