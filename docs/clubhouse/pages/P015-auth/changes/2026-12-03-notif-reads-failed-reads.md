# P015-auth — Changelog

## 2026-12-03 — The welcome says a failed notifications read failed

```text
Design package: none (placeholders audit 2026-12-03, item 2)
PR/commit: claude/ch-placeholders-notif-reads
Contract IDs: CH-15201 (wider: any failed feed read, or no session)
Actions: none
Data impact: none
Held items: none
```

### Changed

- `getUnifiedNotifications` answers `success: false` when any read it rests on fails (either
  table's rows or an unread count) and when there is no session. `loadWelcome` already reads a
  failure as `news.failed`, so the card says "Updates didn’t load" + "They’ll be waiting in your
  notifications." (CH-15201) instead of "You’re all caught up" (CH-15301) for a feed it never
  read. Continue is there either way.

### Why

- Placeholders audit 2026-12-03, item 2: a failed read must never look like "nothing".

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `notification-teams.test` (CH-15201: each failed read and no session answer `success: false`);
  the existing `auth.test` and `auth-server.test` CH-15201 cases cover the card's notice.
