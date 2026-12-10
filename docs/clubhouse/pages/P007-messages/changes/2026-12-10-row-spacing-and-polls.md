# P007 — Changelog

## 2026-12-10 — Messages: a row's text reads as words; a poll says "poll" last

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `ConvRowButton.tsx`: a space between the row's name, time and preview
  (whitespace in a flex row draws nothing), so its text is "Eli Brandt 8:14 AM
  You: …", not "Eli Brandt8:14 AMYou: …".
- `convRowLabel`: a poll's name says the question as drawn (glyph, then the
  question) and "poll" after it, not "Poll:" first.

### Why

- axe label-content-name-mismatch on every inbox row, both roles and both
  widths.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, and axe
  (label-content-name-mismatch) on the fixture preview at 1440 in Chromium and
  at 402 in WebKit: 0 violations. Not seen in Safari or on an iPhone.
