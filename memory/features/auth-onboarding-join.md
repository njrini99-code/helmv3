# Feature: Auth Onboarding And Join

## Status

- active

## Current State

Auth, onboarding, and join flows establish user identity, role-specific setup, player/coach profiles, and team membership. This is the front door for GolfHelm and a dependency for every dashboard feature.

Clubhouse sign-in keeps the form in server HTML and ships a still of the painted
course while its animation chunk loads. The phone layout sizes its artwork
against the small viewport, with a scrollable form sheet. Its welcome frames the
hole and cup, with a gentle camera push completed before automatic phone
navigation. A protected reading veil keeps the greeting clear over trees; its
text never blurs. The updates card uses an opaque floating surface. Reduced
motion holds the camera still. Sign-in credentials, invite
destinations, stale-bundle recovery and session behavior use the existing shared
auth logic; this visual path does not change access control. Implementation:
`src/clubhouse/screens/auth/`, page contract and design:
`docs/clubhouse/pages/P015-auth/`.

Sign-in also gates duplicate submissions synchronously before React commits the
busy button. The gate stays set through a successful handoff or stale-bundle
reload; a refused or failed attempt releases it so credentials can be retried.

Resuming player onboarding (a sign-in after "account created but session could
not be established", or on a phone that lost the draft) starts at the first
question the account does not answer (`resumeStep` in
`src/clubhouse/screens/onboard/logic.ts`): name, class, then Your game.
`/golf/player?joinCode=` is read on the server so the team is named from the
first question. The server's account wins over a kept draft, a draft kept for
another email is ignored, and a new link's code replaces the draft's. Finishing
returns the server's `joinError`; the one-team rule is unchanged (a player
already on a team is told to leave it in Settings or ask the coach), and a
finish with no code offers "Enter a team code" rather than looking complete.
Sign-up's sign-in links carry the typed code as `returnTo`. `/golf/join/[code]`
cleans the address to its letters and numbers before it feeds a redirect. The
signup code check and its pre-signup re-check are throttled per (IP, normalised
code): 60 an hour for one code, and each new code an IP tries spends one of ten
an hour; account creation is 60 an hour per IP, and its throttle says "Too many
sign-ups from this network" rather than "code didn't match" (owner-delegated
default, 2026-11-24).

Coach and player onboarding are separate routes. Join-code links can redirect users into player onboarding when the player profile is incomplete.

## Primary Entry Points

### Routes

- `src/app/golf/(auth)/**`
- `src/app/golf/(onboarding)/coach/**`
- `src/app/golf/(onboarding)/player/**`
- `src/app/golf/join/[code]/**`
- `src/app/api/golf/auth/sign-out/route.ts` — Clubhouse sign out: POST, same-origin
  only (Origin vs the Host / forwarded host), ends the session server-side (global,
  then a local fallback that always clears this device's cookies) and deletes the
  active-team cookie in the same response. Replaces the `clearActiveTeam()`
  server action, whose cookie write re-rendered the page under the redirect.

### Components

- `src/components/golf/onboarding/**`
- `src/app/golf/join/[code]/golf-join-team-client.tsx` (was removed with Fairway, 2026-11-14)
- src/components/golf/settings/JoinTeamSection.tsx (was removed with Fairway, 2026-11-14)

### Actions And Services

- `src/app/golf/actions/auth.ts`
- `src/app/golf/actions/onboarding.ts`
- `src/app/golf/actions/access-code.ts`
- `src/app/golf/actions/roster.ts`
- `src/lib/auth/**`
- `src/lib/supabase/**`
- `src/hooks/use-presence.ts` — authenticated, best-effort presence heartbeat.
  It validates the current session before its RPC, serializes overlapping ticks,
  and does not turn its own request deadline, or a request that never reached
  the server (`isTransientNetworkErrorMessage`), into a product error.
- `src/lib/observability/golf-login-outcome.ts` — `recordLoginOutcome`,
  called from every `loginActionImpl` return branch (Sentry
  `helm.auth.*` + a structured log line). Lives in its own module rather
  than inside `auth.ts` itself: that file opens with `'use server'`, and
  Next.js requires every export from such a file to be an async Server
  Action, which this synchronous telemetry helper is not.

## Core Data

- `users`
- `organizations`
- `memberships`
- `golf_coaches`
- `golf_players`
- `golf_teams`
- `golf_team_members`
- `golf_team_join_requests`

## Data Flow

```txt
User signs in
  -> Supabase auth session
  -> reset the shared idle marker in the successful login response
  -> role/profile lookup
  -> route to coach/player onboarding or dashboard

Coach onboarding
  -> create coach profile/team/org context
  -> prepare invite/join path

Player onboarding
  -> create player profile
  -> optional joinCode handoff

Join code
  -> validate auth and player profile
  -> lookup team by join_code
  -> create membership or join request depending on approval flow
```

## Business Rules

- Server actions must call `supabase.auth.getUser()` before database access.
- Every successful password/demo sign-in must call `resetSessionIdleMarker()` before redirecting. The idle marker intentionally survives old sessions; failing to replace it makes middleware immediately invalidate a fresh session and forces a second sign-in.
- Join codes are team-scoped and should be treated case-insensitively where the route expects that behavior.
- Incomplete player onboarding should redirect to player onboarding with join context preserved.
- A session that expires mid-request on `/golf/dashboard` (passes the top-of-page check, fails the data-fetch re-validation with `Not authenticated`) redirects to `/golf/login?returnTo=/golf/dashboard` instead of hitting the error boundary. Retryable auth failures (network / GoTrue 5xx) still surface to the error boundary — only a genuinely missing/expired session redirects.
- College/coach/player role rules must be respected before granting dashboard access.
- A super-admin (`SUPER_ADMIN_USER_IDS`) lands on Helm Bridge (`/admin`) after
  sign in only when the account has no golf coach or player profile (the
  admin account). A super-admin who is also a coach or a player signs in as
  that coach or player (the welcome, then their dashboard) and reaches the
  Bridge from the menu (owner, 2026-11-30; pinned by
  `src/app/golf/actions/__tests__/auth-login-super-admin.test.ts`).
- Service-role logic must stay server-only and admin-bounded.
- A team join code signs up players only. `signupActionImpl` refuses any
  other role on a roster code before `auth.signUp` runs, so no account is
  created. Assistants join with a staff invite code, whose role lives in a
  signed token. There is no service-role assistant join; pinned by
  `src/app/golf/actions/__tests__/assistant-join-surface.test.ts` and
  `auth-signup-gate.test.ts`.

- A player's team code rides on the account, not only the browser:
  `signupActionImpl` stores it as `user_metadata.join_code`, and
  `loadPlayerOnboard` uses it when the URL has no `?joinCode=`. A
  player who confirms on another device still finishes on that team
  (`src/clubhouse/data/__tests__/onboard-team.test.ts`).
- A staff code at sign-up is checked like the invite link: the token's
  expiry and its single-use nonce, before `auth.signUp`, so a used code
  creates nothing (`auth-signup-staff-code.test.ts`).
- Only a refused password (`invalid_credentials`) counts toward the
  sign-in lockout. Unconfirmed email, GoTrue throttling and outages
  return their own messages (`auth-login-failures.test.ts`). The
  per-IP sign-in limit is 60 a minute, sized for a team on one campus
  IP.
- A coach login (a coach row, or `user_metadata.role = 'coach'`) never
  gets a first player profile through `completePlayerOnboarding`.
- Settings password changes use sign-up's `passwordProblem` rules.
- The demo account's sign-out (route and idle timeout) is local scope,
  and the demo refresh cron restores the demo login's password and
  email.
- Held: `20261125130000_golf_auth_integrity.sql` copies email changes
  from `auth.users` to `users` and the profile tables, and stops
  self-edits of `users.email`. It also adds a case-insensitive unique
  join code, a coach refusal in
  `golf_join_team_with_code`, and pending-only player join requests.

- A head coach can be set up and welcomed by the owner with
  `npm run golf:coach-welcome -- --env production --coach-email <email> ...`
  (`scripts/golf/send-coach-welcome.mjs`, a dry run unless `--send`). For a
  new coach it writes the rows coach onboarding writes (login with role
  coach, organization, coach profile, one team per `--teams` entry, a
  head-coach staff row each), checks the temporary password signs in, then
  sends the Locker welcome email (login, temporary password, team codes)
  through Resend. An existing coach's password is replaced only with
  `--reset-password`; `--current-password` emails the one they already have
  (from `COACH_PASSWORD`, checked by signing in, account unchanged). `--preview-to` sends a preview and changes nothing.

## UI Contract

- Auth/onboarding errors should be specific enough to recover: not signed in, missing profile, invalid code, already joined, or pending approval.
- Join confirmation should show team identity before mutating membership.
- Mobile onboarding should use the shared app shell patterns where applicable and avoid losing progress.
- A route's `loading.tsx` reserves the page's paint at t=0 — for a
  `'use client'` page holding its own `loading` state that is that
  component's loading branch, not its settled layout. A route whose
  `page.tsx` is a pure `permanentRedirect` shim renders `bg-canvas` only:
  no geometry, and no real `<h1>` for a screen that never mounts.
  These routes legitimately still use the legacy
  `GenericPageSkeleton`/`FormPageSkeleton` family, which carries no
  `role="status"`/`aria-busy` of its own — the call site supplies them.

- `/golf/reset-password` is Clubhouse's `ResetPassword`
  (`src/clubhouse/screens/auth/ResetPassword.tsx`) in the sign-in room
  (`GateFrame`). States: checking, form, expired (asks for a new link in place
  via `requestPasswordResetAction`), sent, saved. The link is still the only
  authorization: every load verifies the recovery `token_hash` first
  (`reset-writes.ts`), nothing is updated before it succeeds, and the token is
  stripped from the URL once verified. A successful save signs out every other
  device (owner decision) and keeps this one signed in; Continue goes to
  `/golf/dashboard`.
- GolfHelm reset emails go through Resend (`src/lib/auth/send-password-reset.ts`),
  never Supabase's mailer, so `supabase/templates/recovery.html` does not reach
  golf users. `src/lib/auth/golfhelm-reset-email.ts` renders the same design for
  the Resend path; a test fails if the two drift. The Supabase template still
  serves Baseball and Lift Lab client-side resets.
- `/golf/forgot-password`: a signed-out visitor is sent to the sign-in panel's
  reset form (`/golf/login?view=forgot`); a signed-in one gets the same form in
  the sign-in room with their address filled in (`SignedInReset`, CH-15920,
  2026-11-18). The Fairway page and its `AuthCanvas` are deleted.
- `/golf/join` and `/golf/join/[code]` are Clubhouse's `JoinCode` and
  `JoinTeam` in the sign-in room. `/golf/join` reads no session: anyone can
  enter a code. The in-app links to it come from signed-in players.
- Every error page and the 404 outside the dashboard are drawn in the sign-in
  room (`GateError`, `GateNotFound`); only `/golf/admin` keeps Fairway.
  `clubhouse:check` fails on Fairway UI under non-admin `src/app/golf`. Who
  each address is for (coach, player, shared, signed-out):
  `docs/clubhouse/generated/CLUBHOUSE_ROUTE_MAP.md`.
- Onboarding (player and coach): the submit-failure banner is `role="alert"`
  and is referenced by the "Complete Setup" button's `aria-describedby`. A user
  step change moves focus to the new step's `<h1>` (`tabIndex={-1}`). The
  first paint and a restored coach draft do not. The coach completion screen's
  primary action is **Invite players**, which goes to `/golf/dashboard/roster`
  (join code and invite flow). "Go to dashboard" is the secondary action.

## Known Risk Areas

- Join flow can create duplicate membership or request records if idempotency is not guarded.
- Missing profile/onboarding state can cause redirect loops.
- Auth helpers and route guards can silently drift from server-action auth requirements.
- **A join/claim/accept-invite flow reads its target resource BEFORE the
  membership that would authorize reading it exists — an RLS tightening on
  that resource's SELECT policy can silently break the flow meant to create
  that very membership.** This happened for real: closing a `golf_teams`
  leak with `USING (is_golf_team_coach(id) OR is_golf_team_player(id))`
  broke `validateGolfPlayerCanJoinTeam` (`src/app/golf/actions/teams.ts`),
  whose pre-flight "does this team exist?" read used the same policy — a
  player about to join is neither a coach nor a player yet, so the read
  returned zero rows, reported "Team not found", and abandoned the join
  before the `SECURITY DEFINER` insert (which works fine) ever ran. Both
  `/golf/join/[code]` and signup-with-team-code funnel through
  `processGolfTeamInvitation` (`src/app/golf/actions/onboarding.ts`), so the
  blast radius of a similar future tightening would again be total. Any
  future SELECT-policy change on a table read during onboarding/join/claim
  must be checked with the role-impersonation technique in
  `memory/context/engineering-methodology.md`'s Row-Level Security section,
  specifically as a user in the PRE-membership state — a probe shaped like
  an existing member proves nothing here. A shared-mock unit test cannot
  catch this class either, because a mock that returns seeded data for every
  `.from(table)` call can never express a denial. (STU, source:
  `rls-tightening-broke-the-flow-it-guarded.md` dated 2026-08-04; verified
  2026-09-05 that `validateGolfPlayerCanJoinTeam` and
  `processGolfTeamInvitation` both exist at the cited paths.)

## Tests To Prefer

- `e2e/auth.spec.ts`
- `e2e/golf-team-join.spec.ts` no longer exists — join flows are covered by `e2e/auth.spec.ts`
- `src/test/lib/auth/**`
- RLS tests when membership or join-request tables change.

## Related Docs

- `docs/architecture/COMPREHENSIVE_AUTH_SYSTEM_PLAN.md`
- `docs/architecture/USER_ROLE_DATA_OWNERSHIP.md`
- `docs/security/auth-config.md`
