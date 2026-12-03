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
  "Loading attachments" (CH-10411). It replaces the line "Loading attachments…". The wait goes
  through the shared loading path (`useBusy`, `useBusyReveal`): nothing new for 150 ms, the tiles
  held at least 300 ms, the files fading in over the quick beat. The tiles are still (no shimmer,
  no new motion) and use the file tile's own box (`.ch-hb-ann__file`) in the list's own `ul`, so
  no new spacing; `.ch-hb-ann__fskel-t` only sets the progress cursor, and the lead post's dark
  canopy gives the bars its light ink.
- The Team Hub nav badge (a player's announcements, tasks and travel) holds its last value when a
  count's read fails, never 0 (the shell's CH-1212, drawn by `badgeCount`).

### Why

- Placeholders audit 2026-12-03, items 2 (a failed read said "Nothing new"), 14 (badges dropped
  to 0 on a failed count read) and 25 (attachments showed only a line of text while loading).

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `wiring-p010-hub.test` (CH-10411: the tiles while the read waits, one per file, no text, then
  the files), `notification-teams.test` (CH-10202), `player-badge-read-failure.test` and
  `badge-hold.test` (CH-1212).
