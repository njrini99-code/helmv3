# Helm knowledge index

The one starting map. Read the row for what you are touching and nothing else. Trust order:
live state and generated files, then code and tests, then the documents below, then history.

## Features
| Feature | Also called | Hub |
| --- | --- | --- |
| Clubhouse | GolfHelm UI, the dashboard | `docs/features/clubhouse/README.md` |
| CoachHelm | the AI coach, Ask, insights | `docs/features/coachhelm/README.md` |
| Rounds and shot tracking | round entry, scorecard, live rounds | `docs/features/rounds-and-shot-tracking/README.md` |
| Stats | strokes gained, scoring, trends | `docs/features/stats/README.md` |
| Calendar | events, schedule | `docs/features/calendar/README.md` |
| Qualifiers | qualifying rounds, standings | `docs/features/qualifiers/README.md` |
| Messages | chat, threads, polls | `docs/features/messages/README.md` |
| Roles and permissions | RLS, coach/player/staff/admin | `docs/features/roles-and-permissions/README.md` |
| Helm Bridge | admin spaces, ops | `docs/features/helm-bridge/README.md` |
| BaseballHelm | baseball app | `docs/features/baseballhelm/README.md` |
| Lift Lab | lifting | `docs/features/lift-lab/README.md` |

Each hub has the same sections: purpose, behavior (Nick confirms), code pointers, references, checks.

## Cross-cutting
| Topic | Start here |
| --- | --- |
| Database schema | `src/lib/types/database.ts` (generated); map `docs/architecture/system-maps/helm-database-map.md` |
| Migrations and production apply | `docs/operations/APPLY_PATH.md`, `supabase/migrations/HELD.md`, `docs/operations/LOCAL_DATABASE.md` |
| Clubhouse design | `design/refresh/DESIGN_LANGUAGE.md`, `src/clubhouse/styles/tokens.css` |
| Fairway design (admin, baseball, CRM) | `src/styles/design-tokens.css`, `DESIGN.md` |
| Checks and CI | `docs/operations/GATES.md`, `docs/operations/CI_RUNBOOK.md` |
| Deploy and rollback (Nick asks first) | `docs/setup/DEPLOY.md` |
| Environment and services | `docs/setup/ENVIRONMENT_VARIABLES.md`, the `helm-tools` skill |
| Errors and monitoring | `docs/operations/SENTRY_MONITORS.md`, the `helm-sentry` skill |
| Worktrees and disk | `docs/operations/WORKSPACES.md` |
| How the agent layer works | `docs/agents/README.md` |

## History (read only when asking why)
Past decisions, incidents and plans: `memory/decisions/`, `memory/incidents/`, `docs/archive/`,
dated files in `docs/operations/` and `docs/clubhouse/`, and merged PRs. They explain the past; they
do not override code, tests or a hub. The previous agent instructions are in
`docs/archive/agent-layer-2026-12/`.
