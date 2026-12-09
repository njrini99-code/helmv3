# Messages
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
Team messaging between coaches and players: threads, replies, polls, read receipts.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- UI: `src/clubhouse/screens/messages/`, route `src/clubhouse/routes/messages.tsx`.
- Logic: `src/lib/golf/message-*.ts`, `conversation-audience.ts`, `unread-message-count.ts`.

## Shared references
- `docs/clubhouse/pages/P007-messages/`; `docs/clubhouse/messages-v2/`.

## Verification
`npm run test:file -- src/lib/golf`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
