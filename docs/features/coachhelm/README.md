# CoachHelm (AI coach)
Status: current. Behavior lives in the Clubhouse page docs linked below; this
hub only routes. Owner: Nick.

## Purpose and roles
CoachHelm reads a team's and a player's golf data and turns it into insights,
plans and chat answers for coaches and players.

## Observable behavior
Written down and approved in the Clubhouse page docs. Read these, not this file:

| Page | Behavior, design, wiring | Every state (errors, empty, loading, toasts) | Every button and action |
| --- | --- | --- | --- |
| P013 — CoachHelm | [page docs](../../../docs/clubhouse/pages/P013-coachhelm/PAGE.md) | [catalog](../../../docs/clubhouse/catalog/coachhelm.md) | [manifest](../../../config/clubhouse/pages/P013-coachhelm.json) (5 actions) |

## Implementation pointers
- Engine and reads: `src/lib/coachhelm/` (start at its `README.md`).
- UI: `src/clubhouse/screens/coachhelm/`, route
  `src/clubhouse/routes/coachhelm.tsx`, page
  `src/app/golf/(dashboard)/dashboard/coachhelm/`.
- API: `src/app/api/coachhelm/`. How Helm calls Claude: the `helm-claude-sdk`
  skill.

## Shared references
- `docs/clubhouse/pages/P013-coachhelm/`;
  `docs/architecture/coachhelm-evidence-contract.md`;
  `docs/architecture/coachhelm-visual-playbook.md`.

## Verification
Tests beside the code in `src/lib/coachhelm/**/__tests__/`; `npm run test:file
-- src/lib/coachhelm`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.

- 2026-12-11: Ask digests ("answers that come to you"). After a tournament or a
  qualifier finishes, the hourly `coachhelm-ask-digest` cron writes each coach
  a digest of two to six lines, drawn at the top of Ask's home; each line fills
  the message box with a question. Figures come from the screens' loaders
  (`src/clubhouse/data/ask-digest.ts`); the model (Claude Opus 5.5, effort low,
  Message Batches at half price) only words them and a template stands when it
  does not (`src/lib/coachhelm/v3/ask-digest/`). Daily cap
  `COACHHELM_ASK_DIGEST_DAILY_USD` (default $1). Table
  `golf_coachhelm_ask_digests` is held (`20261211150000`, HELD.md); push is
  off per team until `preferences.ask_digest_push` is true. Wording and push
  are claimed by conditional updates, so overlapping runs never double-send;
  digests are kept 30 days. Change note:
  `docs/clubhouse/pages/P013-coachhelm/changes/2026-12-11-ask-digests.md`.
- 2026-12-11: the player's Ask can act (owner, 11 Dec 2026). Two tasks, each
  behind the player's own Confirm and the 8 s Undo: `rsvp_event` (going, maybe,
  not going, through `respondToEvent`) and `acknowledge_announcement`
  (`acknowledgeAnnouncement`), in
  `src/lib/coachhelm/v3/chat/tasks/player-tasks.ts`. The player id is the
  session's, never the model's. A card is a ledger row the player owns
  (`golf_coachhelm_action_runs.player_id`, migration 20261211130000, HELD until
  the owner applies it; until then the player is told actions are not available
  yet and nothing is offered). The player's Confirm runs with no model call
  (`player-actions.ts`): the receipt card is the record. A confirmed card
  commits after its 8 s window in the same request (`after()`), page open or
  not; a card whose function was cut off is committed at the start of the
  player's next request (`sweepPlayerHeld`, the coach sweep `sweepHeld` made
  owner-generic). Not built: a note on an RSVP (the app has none for a player
  and clears `notes` on a player's write) and answering a poll (the app writes
  votes from the browser only, no server action to wrap).
- 2026-12-11: Ask depth. A coach's "why" question (classifier in
  `engine/effort.ts`, no model call) runs at effort high for that turn only,
  by a per-message effort on the turn's system message (beta
  `mid-conversation-output-config-2026-07-01`, feature group `turn_effort`);
  the next turn goes back to medium. The player's Ask is unchanged (Haiku 5.5
  is already at high). Verified answers: 15 of the most-asked questions
  (`verified-answers.ts`) are matched from the words, the turn note tells the
  model to call `get_verified_answer`, which runs the existing read with a
  fixed input; the answer leaf shows a Verified mark. Details:
  `src/lib/coachhelm/v3/chat/engine/CONTRACT_NOTES.md`, "2026-12-11 (DEPTH)".
- 2026-12-11: Ask actions. New tasks (deferred, found by tool search):
  update_qualifier, confirm_qualifier_selection, publish_lineup, close_poll,
  unpublish_practice_plan, update_recruit_stage; create_trip can link its event
  and announce. New reads: get_messages, get_recruits. Player RSVP: see the
  entry above. Details: `src/lib/coachhelm/v3/chat/engine/CONTRACT_NOTES.md`,
  "2026-12-11 (ACTIONS)".
- 2026-12-11: Ask's figures carry their counts and Ask reads more of what the
  app holds (owner package): attempts beside every rate, one metric id per Stats
  row, shot-tracked or estimated strokes gained always stated, the trend against
  the previous window, splits (round type, event round, course, hole
  conversions, putts by break, driving distance), a new `explain_change` read,
  and drill results against the targeted stat (`get_practice` part
  `drill_outcomes`). Ask no longer compares with any division or level average
  (owner rule, 11 Dec). Detail: `src/lib/coachhelm/v3/chat/TOOLS.md`.
- 2026-12-10: the hidden v2 writer is retired. The after-round run
  (`triggerPlayerInsightsAfterRoundImpl`,
  `src/app/golf/actions/insights-coachhelm.ts`) writes no `metadata.v2_engine`
  rows, no longer sweeps them to `dismissed` after 3 days, and pushes the coach
  only the count of reads that run made visible (`metadata.first_visible_at`,
  through `applyInsightVisibility`). The coach file's dismissed/Undo list reads
  v3 rows only (`V3_ENGINE_FILTER`). Existing v2 rows stay in the table, unread.
- 2026-12-10: `src/lib/coachhelm/v2/` is renamed `src/lib/coachhelm/core/` (git
  mv, every importer repointed, no shim). Dead parts went with it: the uncalled
  Scan Team action `generateAlerts` (`actions/alerts.ts` keeps `getAlertCounts`)
  and the orchestrator's threshold helpers, the old warmup-hole and tee-strategy
  generators, `convertV2ToInsightRecord` / `weightInsightsByPhilosophy`, and
  seven unreachable modules. Layout: `src/lib/coachhelm/README.md`.
- 2026-12-11: Ask is measured (branch `agent/ask-measure`). Each chat turn
  stores a `data-turn-measure` part with its row (never sent or drawn): surface,
  attempt, chip, how it ended, the API's stop reason, cost, cache read/write
  tokens, ms to first word and in all, steps, dropped features, fallback model,
  and each tool call's name and outcome kind (no input, no figure). The row's
  `cost_usd` is filled, and the browser's message id is the stored row's id. A
  question from a follow-up chip carries a `data-ask-source` part on its user
  row. Coaches and players rate an answer (thumbs and an optional reason,
  `rateAnswer` in `src/app/golf/actions/coachhelm-feedback.ts`, RLS client). The
  held migration `supabase/migrations/20261211120000_coachhelm_ask_measure.sql`
  adds `golf_coachhelm_chat_feedback` and five ledger columns; until it is
  applied a rating is `unavailable` (kept on screen) and the ledger row is
  written without the columns. Weekly report, SELECT-only:
  `node scripts/coachhelm/ask-usage-report.mjs`.
