# P001-shell — Changelog

## 2026-12-03 — The phone sheet reaches the bottom of the screen

```text
Design package: none (CoachHelm audit 2026-12-02, finding 12)
PR/commit:      agent/coachhelm-fixes
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/shell.css`: on the phone `.ch-canvas` is at least `100dvh` tall, so a short
  page's lit paper reaches the bottom edge, with no band of darker linen under it.
  It is border-box and starts under the bar, so it adds no scroll (Playwright WebKit,
  390x844: scrollHeight 844 on the empty player tab and on Ask). The quick chat's
  header keys keep their 30px look and answer a 44pt target (`styles/quick-chat.css`).
  The cross-page entry is `docs/clubhouse/changes/2026-12-03-coachhelm-audit-shared.md`.

### Why

Owner audit, 2 Dec 2026: the player's CoachHelm tab with no rounds ended mid-screen
over a darker band.
