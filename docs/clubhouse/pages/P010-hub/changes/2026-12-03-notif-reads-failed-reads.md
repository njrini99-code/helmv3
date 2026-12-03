# P010-hub — Changelog

## 2026-12-03 — Updates say a failed read failed; attachments wait as tiles

```text
Design package: none (placeholders audit 2026-12-03, items 2, 14 and 25)
PR/commit: claude/ch-placeholders-notif-reads
Contract IDs: CH-10202 (wider: any failed feed read, or no session); CH-10411 new
Actions: none
Data impact: none
Held items: none
```

### Changed

- Updates: `getUnifiedNotifications` answers `success: false` when any read it rests on fails, or
  there is no session, so Team Hub shows "Updates didn’t load" with Try again (CH-10202) instead
  of "Nothing new" (CH-10302) for a feed it never read. `loadTeamHub` already read a failure as
  `updates.error`; no screen change was needed.
- A post's attachments (`screens/hub/parts.tsx`, `Attachments`): while the list is read the first
  time it opens, it shows one grey tile per file the post's count names (up to four), each a
  name bar and a type tag in the file tiles' size, built from the shared `Skeleton` and read as
  "Loading attachments" (CH-10411). It replaces the line "Loading attachments…". The tiles are
  still (no shimmer, no new motion); `.ch-hb-ann__fskel` and `.ch-hb-ann__fskel-t` in
  `styles/hub.css` give the geometry, with the lead post's dark canopy colours.
- The Team Hub nav badge (a player's announcements, tasks and travel) holds its last value when a
  count's read fails, never 0 (the shell's CH-1212).

### Why

- Placeholders audit 2026-12-03, items 2 (a failed read said "Nothing new"), 14 (badges dropped
  to 0 on a failed count read) and 25 (attachments showed only a line of text while loading).

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `wiring-p010-hub.test` (CH-10411: the tiles while the read waits, one per file, no text, then
  the files), `notification-teams.test` (CH-10202), `player-badge-read-failure.test` (CH-1212).
