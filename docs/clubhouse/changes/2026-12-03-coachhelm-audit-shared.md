# Clubhouse (cross-page) — Changelog

## 2026-12-03 — The phone sheet fills the screen; Modal says it is modal; quick chat keys reach 44

```text
Design package: none (CoachHelm audit 2026-12-02, findings 6, 7, 12)
PR/commit:      agent/coachhelm-fixes
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/shell.css`: on the phone the canvas is at least `100dvh` tall, so a short
  page's lit paper reaches the bottom edge instead of stopping mid-screen over a
  band of darker linen (finding 12: a player's CoachHelm with no rounds). The canvas
  is border-box and starts under the bar, so it adds no scroll (WebKit 390x844:
  scrollHeight 844 on the empty player tab and on Ask).
- `ui/Modal.tsx`: `aria-modal="true"` beside its `aria-labelledby`. It is always
  opened with `showModal`, so behaviour is unchanged (finding 7).
- `styles/quick-chat.css`: New chat, Open Ask and Close keep their 30px look and
  answer a 44pt target through an `::after` reach (finding 6).

### Why

Owner audit, 2 Dec 2026 (`~/helm-audit-runs/2026-12-02-coachhelm-audit/REPORT.md`).
