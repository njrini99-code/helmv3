# INC-2026-12-10: a dropped presence heartbeat reopened a Bridge incident

- Feature: `auth_onboarding_join`
- Surface: every authenticated golf route (usePresence runs in the dashboard layout); observed on `/golf/dashboard/recruiting`, Safari 27 on macOS
- Status: FIX IN PR (agent/health-20261210-1702, desktop health routine); production af5aa02b9 as of 2026-12-10 23:50Z
- Risk: R1. Client log filter only. No schema, RLS, grant or behaviour change.
- Signal: Bridge fingerprint `a64ca4d5`, message `Presence heartbeat RPC failed: msg=TypeError: Load failed (<project>.supabase.co)`, 2026-10-24 20:18Z (auto-resolved by triage as transport-layer) and again 2026-12-10 22:28Z (regression), one event each.

## What was wrong

`src/hooks/use-presence.ts` skipped only supabase-js's request deadline
(`isPresenceHeartbeatTimeout`). A request that never reached the server
resolves as a value whose text is the engine's transport wording (Safari
`TypeError: Load failed`, Chrome `Failed to fetch`), so it fell through to
`logError` and reopened the fingerprint, although presence is best effort
and the next tick retries.

## Fix

Before reporting, the hook also returns on
`isTransientNetworkErrorMessage(describeError(error))`, the shared transport
classifier (`src/lib/transient-network-error.ts`). A failure that came back
from the server (for example a 42501 from an expired JWT) is still reported.

## Proof

- `src/hooks/__tests__/use-presence.test.tsx`: the three new transport tests
  (WebKit, Chrome, Firefox wordings) fail before the fix (logError called
  once) and pass with it; a new test pins that a 42501 is still reported.
- Replay: `replay/manifests/presence-transport-failure-2026-12-10.yml`.

## Verify in production

After deploy: no new `Presence heartbeat RPC failed: msg=TypeError` rows in
admin_events; `a64ca4d5` stays quiet.
