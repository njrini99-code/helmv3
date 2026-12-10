# CoachHelm engine: core and v3

There is one CoachHelm. Its code lives in two folders:

| | Files | Role |
| --- | --- | --- |
| `core/` | 62 | Engine entry and plumbing: the after-round orchestrator (`analyzePlayer`), post-round trigger and its bridge, the visibility gate, insight types and upsert, mining, prediction, learning, calibration, stats, trends and shot analysis |
| `v3/` | 376 | Generators, composite insights, support pass, counterfactuals, genome, goals, LLM composition, chat, qualifying, ranking, visibility |

`core/` was `v2/` until 2026-12-10. The name said "old engine", but by then
nothing in it was a second engine: the hidden v2 writer had been retired
(#2831) and what stayed was the live foundation v3 runs on. The folder was
renamed with `git mv` (history follows) and every importer repointed; no
re-export is left at the old path. Dead parts were deleted in the same change
(the `generateAlerts` scan and its threshold helpers, the old warmup-hole and
tee-strategy generators, `to-insight-input`, `tour-only`, `baseline-registry`,
`standing-injection`, `approach-analytics`, `team-pattern-generator`,
`stats-cache-baseline`).

## The live path

- The round-submit action calls `core/post-round-trigger.ts` after every
  completed round. That trigger reaches the engine through
  `core/trigger-insights-bridge.ts`, which `actions/insights-coachhelm.ts`
  registers at module load. The `coachhelm-roster-sweep`, `coachhelm-safety-net`
  and `jobs/consume` routes reach the same trigger.
- `core/orchestrator.ts` (`analyzePlayer`) runs the v3 generators
  (`putt-distance`, `scrambling`, `par-type`, `approach-miss`, `tee-strategy`
  and the rest) plus one generator of its own, `core/mining/course-management.ts`
  (`generateWorstHolesInsights`), then composite synthesis and the support pass.
- `core/insights/types.ts` and `core/insights/upsert.ts` are the shared insight
  shape and writer; v3 imports them in 25 files.
- `core/gate.ts` decides who sees CoachHelm (Clubhouse data loaders and the v3
  chat stream route).

## Words that still say v2

Data, not folders: `engine_version = 'v2'` rows already in
`golf_coach_insights`, the `post_round_v2` run marker, and telemetry
`featureArea` keys such as `coachhelm/v2/mining/course-management` (kept so
dashboards and the alias table in `src/lib/admin/feature-registry.ts` keep
matching). Replay fixtures under `replay/` keep the `v2/` path because they run
against the commits where that path existed.

## Finding importers

    git grep -nE "coachhelm/core" -- src ':!src/lib/coachhelm/core' ':!*__tests__*' ':!*.test.*' ':!src/test'
