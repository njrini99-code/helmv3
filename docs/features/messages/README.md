# Messages
Status: current. Behavior lives in the Clubhouse page docs linked below; this hub only routes. Owner: Nick.

## Purpose and roles
Team messaging between coaches and players: threads, replies, polls, read receipts.

## Observable behavior
Written down and approved in the Clubhouse page docs. Read these, not this file:

| Page | Behavior, design, wiring | Every state (errors, empty, loading, toasts) | Every button and action |
| --- | --- | --- | --- |
| P007 — Messages | [page docs](../../../docs/clubhouse/pages/P007-messages/PAGE.md) | [catalog](../../../docs/clubhouse/catalog/messages.md) | [manifest](../../../config/clubhouse/pages/P007-messages.json) (20 actions) |

## Implementation pointers
- UI: `src/clubhouse/screens/messages/`, route `src/clubhouse/routes/messages.tsx`.
- Logic: `src/lib/golf/message-*.ts`, `conversation-audience.ts`, `unread-message-count.ts`.

## Shared references
- `docs/clubhouse/pages/P007-messages/`; `docs/clubhouse/messages-v2/`.

## Verification
`npm run test:file -- src/lib/golf`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
