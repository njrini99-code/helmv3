# P002 — Changelog

## 2026-12-03 — Player Home's "From your coach" counts no longer wait on a second sign-in check

```text
Design package: none (first-load performance fix, no visual change)
PR/commit: fix/home-asks-one-sign-in-check
Contract IDs: none
Actions: none
Data impact: none (same function, same rows; no migration)
Held items: none
```

### Changed

- `data/player-home.ts` (`loadPlayerAsks`): the posts to acknowledge come from
  `get_player_hub_announcements` on Home's own client, beside the events and
  tasks reads, instead of through the `getPlayerHubAnnouncements` action, which
  opened a second client and asked the auth server who was signing in before it
  called the same function. The function checks the caller itself
  (`auth.uid()`: the player themselves or a coach on the team, otherwise
  `Forbidden`), so the extra check added a round trip and nothing else.
- An answer that is not a list hides the row (logged `asksAnnouncements`), as
  any other failed read does; an empty answer counts zero.

### Why

Sentry traces of the iPhone app's slow Home loads (3 Dec 2026) showed the
action's sign-in check running before the announcements read on every player
Home: about 230 ms on a cold server, about 50 ms warm, in series with the read
that decides when "From your coach" can render.

### Verification

- `player-asks.test.ts`: the counts are unchanged, a failed or malformed
  answer hides the row, and the function is asked once on Home's client for
  the team and player, with the action never called.
