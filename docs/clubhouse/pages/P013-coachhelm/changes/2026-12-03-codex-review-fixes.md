# P013-coachhelm — Changelog

## 2026-12-03 — CoachHelm: the week's last dollars run; an earlier page refused mid-answer is not skipped (Codex review)

```text
Design package: Codex review findings on PR #2723
PR/commit: agent/codex-tourn-coachhelm
Contract IDs: none new
Actions: none
Data impact: none (no migration)
Held items: none
```

### Fixed

- A player's turn whose claim fills the week's allowance exactly now runs and settles; the gate reads whether the claim
  was allowed, not whether the week now reads "out".
- Show earlier messages keeps its place when a page is refused because an answer is still coming in, so pressing it
  again reads the same page instead of skipping it.
