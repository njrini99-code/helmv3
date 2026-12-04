# P001-shell — Changelog

## 2026-12-03 — The shell hands down who is signed in, for drafts kept on the device

```text
Design package: /Users/ricknini/helm-audit-runs/2026-12-03-design-options/input-keyboards.json (KB-3, KB-4; owner picks)
PR/commit:      agent/keyboard-picks (#2756)
Contract IDs:   none new
Actions:        none
Data impact:    none (the id already reaches the frame; nothing new is read or sent)
Held items:     none
```

### Changed

- `shell/context.tsx`: `ClubhouseMarker` takes an optional `userId` and `useClubhouseUserId()` reads it; null outside
  the shell.
- `shell/ClubhouseFrame.tsx` passes the signed-in user's id. `lib/use-local-draft.ts` keys every draft by it, so on a
  shared phone one coach never sees another's.

### Why

Typed scores and a new event's draft are kept on the device until they save (KB-3, KB-4); they must belong to the
person who typed them.

### Verification

- `lib/__tests__/use-local-draft.test.tsx` (per person, none with no user id); `live-score-fill.test.tsx` and
  `new-event-draft.test.tsx` (another coach never sees it).
- Screenshots: none (no visible change to the shell).
