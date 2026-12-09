---
name: helm-sentry
description: "Investigate a Sentry issue, alert email, production error, or a 'what is breaking' question for Helm Sports Labs (org helm-xs). Use whenever the request points at a Sentry issue id/link, a paging alert, or unexplained production errors — walks issue lookup, code mapping, release classification, database cross-reference, and the grouping rules that determine what counts as one incident."
---

# helm-sentry

Investigation path for a Sentry issue (read-only by default). Every step below names the
exact tool or file to use — do not re-derive any of this by hand or from
memory; the underlying implementations change and this skill can drift.

## 1. Issue: look it up

- `search_issues` on whichever Sentry connector this session has (its
  namespace differs by account and session) to find the issue by query, then `get_sentry_resource` for the full record.
- Pull: title, culprit, event count, first/last seen, and tags — especially
  `sport`, `feature`, `pg_code`, and `supabase_key_error`. These four are the
  ones this codebase deliberately sets (see step 5); anything else is
  Sentry's own default tagging.
- `search_errors` (raw error events, e.g. "how many of these in the last
  hour") and `search_logs` are the companions when the issue-level counts
  aren't enough.

## 2. Code: map the culprit to a file

- Do not re-derive a file path from a route string by hand. Use
  `resolveActionFilePath` and `extractActionName` in
  `src/lib/admin/incident-report.ts` — they already encode the routing
  conventions (sport-prefixed action dirs, the server-action naming scheme)
  that a manual guess will get wrong on anything but the simplest route.

## 3. Release: classify before blaming a deploy

- Use `ReleaseRelationship` from `src/lib/admin/incidents/release-context.ts`
  together with the deploy markers `src/lib/admin/deploy-marker.ts` writes
  (`recordDeployMarker`, one per production sha, written from
  `src/instrumentation.ts`'s Node-runtime `register()`).
- Do not claim "this release caused it" from the issue's first-seen
  timestamp alone — classify the relationship first. An issue that pre-dates
  the release, or that fires from a deploy-adjacent but unrelated cause
  (e.g. the Supabase legacy-key incident below, which was a config
  change, not a code deploy), looks superficially release-shaped without
  being it.

## 4. Database: cross-reference by the right trace id

- For `pg_code`-tagged issues or anything under a `db.*` span, join to
  `error_logs` / `admin_events` using the trace id conventions in
  `src/lib/observability/supabase/sentry-contract.ts`.
- That file documents THREE distinct trace ids that are not interchangeable:
  `helm.trace_id` (the flight-recorder workflow correlation id),
  `sentryTraceId` (Sentry's own distributed-trace id), and the Postgres
  trace id. State explicitly which of the three you used when reporting a
  join — the wrong one silently returns zero or the wrong rows rather than
  erroring.
- For the Supabase side of the same window, use the Supabase connector
  (`mcp__claude_ai_Supabase__*`, production `project_id`): `query_logs` with explicit `iso_timestamp_start`/`_end` around
  the Sentry event (sources `postgres_logs`, `postgrest_logs`, `auth_logs`,
  `edge_logs`), and for timeouts or lock waits
  `supabase inspect db blocking|locks|long-running-queries --linked`. All
  read-only; details in the `helm-supabase` skill.

## 5. Grouping: know what a "count" actually means

Two fingerprint rules run in `beforeSend` in `src/instrumentation.ts`, both
additive to Sentry's own default grouping (`{{ default }}` stays a secondary
axis, so two genuinely different underlying errors never collapse into one
issue just because they share a rule):

- **`pg:<code>`** (`fingerprintByPostgresCode`) — every event carrying a
  recognizable `PGRSTnnn` or 5-char SQLSTATE code groups onto that code,
  tag `pg_code`. Forty variously-worded RLS denials become one countable
  `pg:42501` issue instead of forty.
- **`supabase:legacy-keys-disabled`** / **`supabase:invalid-api-key`**
  (`fingerprintSupabaseKeyError`) — a Supabase auth-key rejection anywhere
  in the exception value or event message (including wrapped forms, e.g.
  the presence heartbeat's `msg=...` prefix), tag `supabase_key_error`.
  Added after the 2026-09-06 legacy-key incident split one root cause
  across four-plus issues (login, deploy marker, presence heartbeat,
  `bridge_write_failed`).

An issue's event count under either rule is "how many times this class of
failure fired," not "how many distinct bugs exist" — do not report the count
as if every occurrence were independently investigated.

## 6. Acting on what you find

Investigating reads only. Once you have shipped a fix, `update_issue`
(resolve, ignore, assign) is fine, but it changes what pages next, so say what
you changed in your report. `analyze_issue_with_seer` is available when the
root cause is not obvious from the event. Detector and routing changes
(`docs/operations/SENTRY_MONITORS.md`, `docs/operations/SENTRY_ALERT_ROUTING.md`)
follow the documented steps there; don't improvise them.
