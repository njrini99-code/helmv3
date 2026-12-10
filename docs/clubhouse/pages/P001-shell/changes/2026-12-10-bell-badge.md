# P001 — Changelog

## 2026-12-10 — Shell: the bell's count sits inside its key on the phone hero

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `shell.css`: on the phone hero the bell's count is drawn at the key's top
  corner (top 0, right 0), not past it.

### Why

- Finding 29: the badge was clipped at the top edge in emulated WebKit. Needs a
  look on a device.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, `npm run
  clubhouse:check` and `npm run clubhouse:css`. Seen in Playwright WebKit at 402
  on the fixture preview. Not seen in Safari or on an iPhone.
