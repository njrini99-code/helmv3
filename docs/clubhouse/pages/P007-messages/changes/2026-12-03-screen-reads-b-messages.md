# P007 — Changelog

## 2026-12-03 — A team chat's row says when its last message didn't load

```text
Design package: none (placeholder audit, screen reads; item 31)
PR/commit: claude/ch-placeholders-screen-reads-b
Contract IDs: CH-7219 (new)
Actions: none
Data impact: none (no new read; a failed read is carried instead of dropped)
Held items: none
```

### Changed

- `src/hooks/golf/use-golf-messages.ts`: the team chat's last-message read keeps
  its error. A failed read is logged (`fetch-team-chat-last-message`) and marks
  the conversation `last_message_failed`.
- `Messages.tsx`, `model.ts`: the flag reaches the row as `lastFailed` when no
  last message is known.
- `inbox/model.ts`: such a chat is not "a thread with no messages", so it stays
  in the list.
- `inbox/ConvRowButton.tsx`: the row reads "Last message didn’t load" in the
  preview's quiet type (CH-7219), never "No messages yet". A thread with truly
  no messages still says "No messages yet".

### Why

- "No messages yet" on a busy team chat whose read failed was false, and could
  hide the chat from the list.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `messages.test` › CH-7219 (a failed read, and a true empty thread);
  `inbox-model.test` › CH-7219; `use-golf-messages.team-chat-last-message.test`
  (failed, empty and loaded reads).
