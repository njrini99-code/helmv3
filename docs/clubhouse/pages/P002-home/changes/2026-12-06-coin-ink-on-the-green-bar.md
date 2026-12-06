# P002 — Changelog

## 2026-12-06 — Latest rounds: the faces on the green bar keep their own ink

```text
Design package: none (owner, 6 Dec 2026, iPhone screenshot: the avatars look washed out; wants the neutral calm coins)
PR/commit:      agent/coin-ink
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `styles/home.css` (phone, the stat sections' bar): the rule that gives the bar's secondary text its pale ink read
  `:is(.ch-hm-meta, p, small, span)`. A coin is a `span.ch-avatar`, and that rule out-specified the coin's own ink
  (`--ch-av-fg`), so the initials of the coach's Latest rounds faces went pale on the pale neutral fill. It now reads
  `span:not(.ch-avatar)`; the coins are the one calm neutral (`--ch-avatar-neutral-*`) as everywhere else.
- `screens/home/__tests__/header-coin-ink.test.ts`: no rule under `.ch-hm-sec__h` may colour a bare `span` without
  excluding `.ch-avatar`. It fails on the old rule.

### Verification

- The new test passes, and fails with the old CSS restored.
- Not seen on a screen (code only this week). A scan of every Clubhouse stylesheet for span rules that could recolour a
  coin the same way gave 418 rule-level candidates, almost all in components that hold no coin; only this one was
  confirmed. Other screens were not individually checked.
