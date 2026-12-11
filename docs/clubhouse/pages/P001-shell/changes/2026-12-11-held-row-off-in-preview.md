# P001 — Changelog

## 2026-12-11 — The Bell's class-hold row stays off in the fixture preview

```text
Design package: none (found by the Clubhouse UI check)
PR/commit:      agent/ui-check-fixture
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `data/shell.ts`: `ChShellData.fixture`, set only by the preview's
  `PREVIEW_SHELL` (`preview/fixtures.ts`), marks a shell drawn from fixtures
  with no backend.
- `shell/context.tsx`: `ClubhouseMarker` carries it; `useClubhouseFixture()`
  reads it. `shell/ClubhouseFrame.tsx` hands it down.
- `shell/BellHeldRow.tsx`: the row reads the player's class day only when the
  shell is not a fixture preview.

### Why

- When `class_awareness_v1` was removed (#2831), the row lost the switch that
  kept it off in `/clubhouse-preview`. Every player preview then called
  `golf_my_class_day` on a Supabase that is not there, and WebKit logged the
  refused call as an uncaught error, so the Clubhouse UI check failed on all
  twelve player screens. In production the live shell never sets `fixture`, so
  nothing changes there.

### Verification

- `shell/__tests__/bell-held-row-fixture.test.tsx`: a signed-in player reads, a
  fixture preview and a coach do not.
- The Clubhouse UI check (CI, WebKit phone and Chromium desk) on this branch.
- Screenshots: none (nothing drawn changes; the row draws nothing in the preview
  either way).
