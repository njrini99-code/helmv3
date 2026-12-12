# CoachHelm — Changelog

## 2026-12-11 — Ask: six new action cards, and a trip card that can announce

```text
Design package: CoachHelm Ask actions (owner, 11 Dec 2026: "Actions is important")
PR/commit: agent/ask-actions
Contract IDs: none
Actions: none (the cards' Confirm, Undo and Not now keys are the existing ones)
Data impact: none (no schema change; each card calls an existing app action)
Held items: none
```

### Added

- Ask cards for six new tasks, drawn by the existing plan body (`cards/index.tsx`, `PlanBody`) with a catalog row each
  (`cards/catalog.ts`): Change the qualifier, Confirm the squad, Post the lineup, Close the poll, Take the plan down, and
  Recruit (stage and next step). Each card's facts name who is told and the exact words, or say nobody is, and its Undo
  line says what is possible after the window ("the app cannot reopen a poll", "the app has no unpublish").
- Preview fixtures for each (`clubhouse/preview/fixtures-chat-capabilities.ts`, refs A33 to A38), so they show in the
  capabilities gallery and the `/clubhouse-preview/coachhelm-*` screens.

### Changed

- The New trip card's primary reads "Add and announce" when the coach asked for an announcement, its reach is "sends",
  and it counts the players told; the announcement's words are a fact on the card. Without an announcement it reads as
  before.
