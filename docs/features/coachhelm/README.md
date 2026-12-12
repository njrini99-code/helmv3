# CoachHelm (AI coach)
Status: current. Behavior lives in the Clubhouse page docs linked below; this hub only routes. Owner: Nick.

## Purpose and roles
CoachHelm reads a team's and a player's golf data and turns it into insights, plans and chat answers for coaches and players.

## Observable behavior
Written down and approved in the Clubhouse page docs. Read these, not this file:

| Page | Behavior, design, wiring | Every state (errors, empty, loading, toasts) | Every button and action |
| --- | --- | --- | --- |
| P013 — CoachHelm | [page docs](../../../docs/clubhouse/pages/P013-coachhelm/PAGE.md) | [catalog](../../../docs/clubhouse/catalog/coachhelm.md) | [manifest](../../../config/clubhouse/pages/P013-coachhelm.json) (5 actions) |

## Implementation pointers
- Engine and reads: `src/lib/coachhelm/` (start at its `README.md`).
- UI: `src/clubhouse/screens/coachhelm/`, route `src/clubhouse/routes/coachhelm.tsx`, page `src/app/golf/(dashboard)/dashboard/coachhelm/`.
- API: `src/app/api/coachhelm/`. How Helm calls Claude: the `helm-claude-sdk` skill.

## Shared references
- `docs/clubhouse/pages/P013-coachhelm/`; `docs/architecture/coachhelm-evidence-contract.md`;
  `docs/architecture/coachhelm-visual-playbook.md`.

## Verification
Tests beside the code in `src/lib/coachhelm/**/__tests__/`; `npm run test:file -- src/lib/coachhelm`.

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
- 2026-12-11: Ask actions. New tasks (deferred, found by tool search):
  update_qualifier, confirm_qualifier_selection, publish_lineup, close_poll,
  unpublish_practice_plan, update_recruit_stage; create_trip can link its event
  and announce. New reads: get_messages, get_recruits. Player RSVP is not built
  (the action ledger is coach-only; needs a schema change). Details:
  `src/lib/coachhelm/v3/chat/engine/CONTRACT_NOTES.md`, "2026-12-11 (ACTIONS)".
- 2026-12-10: the hidden v2 writer is retired. The after-round run
  (`triggerPlayerInsightsAfterRoundImpl`, `src/app/golf/actions/insights-coachhelm.ts`) writes no
  `metadata.v2_engine` rows, no longer sweeps them to `dismissed` after 3 days, and pushes the coach only
  the count of reads that run made visible (`metadata.first_visible_at`, through `applyInsightVisibility`).
  The coach file's dismissed/Undo list reads v3 rows only (`V3_ENGINE_FILTER`). Existing v2 rows stay in
  the table, unread.
- 2026-12-10: `src/lib/coachhelm/v2/` is renamed `src/lib/coachhelm/core/` (git
  mv, every importer repointed, no shim). Dead parts went with it: the uncalled
  Scan Team action `generateAlerts` (`actions/alerts.ts` keeps `getAlertCounts`)
  and the orchestrator's threshold helpers, the old warmup-hole and tee-strategy
  generators, `convertV2ToInsightRecord` / `weightInsightsByPhilosophy`, and
  seven unreachable modules. Layout: `src/lib/coachhelm/README.md`.
