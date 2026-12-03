# P001-shell — Changelog

## 2026-12-03 — The bell says a failed read failed, and a player's badges hold

```text
Design package: none (placeholders audit 2026-12-03, items 2 and 14)
PR/commit: claude/ch-placeholders-notif-reads
Contract IDs: CH-1201 (wider: any failed feed read, or no session); CH-1212 new
Actions: none
Data impact: none
Held items: none
```

### Changed

- `getUnifiedNotifications` (`src/app/golf/actions/unified-notifications.ts`) answers
  `success: false` when any read it rests on fails (either table's rows, either unread count,
  or the older calendar count) and when there is no session (`authExpired: true`). Before, a
  failed read was logged and the rest returned as a success, so the bell could say "You’re all
  caught up" (CH-1302) for something it never read. The bell now shows its didn't-load notice
  (CH-1201) with Try again; a refresh that fails while rows are on screen keeps them there.
- `getPlayerNotificationCounts` (`src/app/golf/actions/player-notifications.ts`) answers `null`
  for each count whose read failed (announcements, including their acknowledgements and
  recipients, tasks, travel and its last-seen mark, calendar notifications), as messages already
  did. `NotificationBadgeProvider` holds every count's last value on a `null`, so the Team Hub and
  Messages badges and the bell's count no longer drop to 0 on a failed poll (CH-1212). A count
  read as 0 still clears its badge. The coach's calendar count (`coach-notifications.ts`) read a
  failed query as 0 the same way; it now answers `null` and is held too.

### Why

- Placeholders audit 2026-12-03, item 2: a failed read must never look like "nothing".
- Placeholders audit 2026-12-03, item 14: player badges dropped to 0 when their count reads
  failed.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `notification-teams.test` (CH-1201 CH-10202 CH-15201: each table's failed read, a failed later
  page and no session answer `success: false`; an empty feed is still an empty success),
  `shell.test` (CH-1201 CH-1302: a failed refresh keeps the list, never "all caught up"),
  `notification-badge-context.test` and the new `player-badge-read-failure.test` (CH-1212).
