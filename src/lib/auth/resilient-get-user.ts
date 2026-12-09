/**
 * Transient-error-tolerant getUser().
 *
 * `supabase.auth.getUser()` is a NETWORK call to the GoTrue auth server. Under
 * burst load (e.g. a mass demo-invite send — 229 entries in 34 minutes on
 * 2026-06-11) every request funnels through Vercel's shared egress IPs into
 * Supabase's per-IP auth rate limits. When the auth server throttles (429) or
 * hiccups (5xx / network), a plain `getUser()` returns `user: null` — and every
 * caller that treats null as "signed out" bounces a *validly signed-in* user to
 * the login page. That is a mass-logout bug, not an auth decision.
 *
 * This helper distinguishes "the auth server said this token is invalid"
 * (return null — a real sign-out) from "the auth server is unavailable"
 * (retry once, then fall back to the LOCAL session from the cookie — no
 * network). The fallback is safe: every actual data query still presents the
 * JWT to PostgREST, which verifies the signature and enforces RLS locally, so
 * a degraded `user` can never read data a forged token couldn't.
 */

import type { User } from '@supabase/supabase-js';

/** Minimal auth-error shape — works for AuthError and fetch failures alike. */
export interface AuthErrorLike {
  name?: string;
  status?: number;
  message?: string;
}

/**
 * True when the error means "auth server unavailable right now", not
 * "this session is invalid": HTTP 429 (rate limited), any 5xx, or
 * supabase-js's AuthRetryableFetchError (network/fetch failure).
 */
export function isTransientAuthError(error: AuthErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (error.name === 'AuthRetryableFetchError' || error.name === 'TimeoutError') return true;
  return error.status === 429 || (typeof error.status === 'number' && error.status >= 500);
}

/**
 * True for auth-js's commit guard (`GoTrueClient._callRefreshToken`): a token
 * refresh COMPLETED, but storage changed under it mid-flight — a concurrent
 * `signOut`, or another tab that rotated the refresh token first — so auth-js
 * discarded the rotated tokens.
 *
 * The critical property: this is a verdict on the REFRESH RESULT, not on the
 * session. GoTrue never said the session is invalid; auth-js chose not to
 * commit a token pair it could no longer prove was current.
 *
 * It carries **status 409**, which is why it needs naming separately. Every
 * "is this a real sign-out?" check in this repo discriminates on 4xx —
 * `isTransientAuthError` above returns false for it, and so does
 * `isTransientAuthCheckFailure` in src/app/golf/actions/golf.ts. So a
 * discarded refresh read as a genuine rejection: `getUserResilient` returned
 * `user: null` on the first call, `getGolfSessionProfile()` returned null, and
 * `src/app/golf/(dashboard)/layout.tsx` ran `redirect('/golf/login')` on a
 * player whose valid, unexpired session was sitting in the cookie the whole
 * time. Same class as the 2026-06-11 mass-logout this file was written for.
 *
 * Treating it as "not a verdict" is also what makes the two underlying cases
 * separate themselves correctly, with no extra branching:
 *   - concurrent signOut  -> storage was CLEARED, the fallback's getSession()
 *                            finds nothing, and the user stays signed out.
 *   - another tab rotated -> storage holds that tab's FRESH session, the
 *                            fallback returns it, and the user stays signed in.
 * First seen 2026-09-04 (JAVASCRIPT-NEXTJS-RR).
 */
export function isRefreshDiscardedError(error: AuthErrorLike | null | undefined): boolean {
  return error?.name === 'AuthRefreshDiscardedError';
}

/**
 * The question `getUserResilient` actually needs answered: did the auth server
 * RULE that this session is invalid? Only a real rejection ends the session.
 * An unavailable auth server and a discarded refresh are both "we still don't
 * know" — retry, then fall back to the local cookie.
 *
 * Deliberately NOT folded into `isTransientAuthError`: that predicate means
 * "auth server unavailable right now" and also drives
 * `signInWithPasswordResilient`'s retry loop, where a discard cannot occur and
 * retrying would be wrong. Two questions, two predicates.
 */
function isNotASessionVerdict(error: AuthErrorLike | null | undefined): boolean {
  return isTransientAuthError(error) || isRefreshDiscardedError(error);
}

function normalizeThrownAuthError(error: unknown): AuthErrorLike {
  if (error && typeof error === 'object') {
    const value = error as { name?: unknown; status?: unknown; message?: unknown };
    return {
      name: typeof value.name === 'string' ? value.name : undefined,
      status: typeof value.status === 'number' ? value.status : undefined,
      message: typeof value.message === 'string' ? value.message : undefined,
    };
  }
  return { message: String(error) };
}

function isStaleRefreshTokenError(error: AuthErrorLike): boolean {
  return /refresh token/i.test(error.message ?? '');
}

async function readUser(supabase: AuthClientLike) {
  try {
    return await supabase.auth.getUser();
  } catch (error) {
    const normalized = normalizeThrownAuthError(error);
    if (isNotASessionVerdict(normalized) || isStaleRefreshTokenError(normalized)) {
      return { data: { user: null }, error: normalized };
    }
    throw error;
  }
}

/** Narrow structural client type so middleware + server clients both fit. */
export interface AuthClientLike {
  auth: {
    getUser(): Promise<{ data: { user: User | null }; error: AuthErrorLike | null }>;
    getSession(): Promise<{
      data: { session: { user: User; access_token?: string } | null };
    }>;
  };
}

/**
 * Cheap sanity check on a LOCAL (unverified) session before the degraded
 * fallback trusts it: the access token must be a well-formed, unexpired JWT
 * whose subject matches the session's user id. This blocks casually forged
 * cookies; a determined forger defeats it (we cannot verify an HS256
 * signature without Supabase's secret), which is why RLS remains the actual
 * enforcement layer — PostgREST verifies the signature on every data query,
 * so a forged degraded identity can never read anything a forged token
 * couldn't (i.e. nothing).
 */
function localSessionLooksAuthentic(
  session: { user: User; access_token?: string } | null,
): boolean {
  if (!session?.user?.id || !session.access_token) return false;
  const parts = session.access_token.split('.');
  if (parts.length !== 3) return false;
  try {
    const payloadJson =
      typeof atob === 'function'
        ? atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/'))
        : Buffer.from(parts[1]!, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { sub?: string; exp?: number };
    if (payload.sub !== session.user.id) return false;
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

const RETRY_DELAY_MS = 250;

function jitteredDelay(): Promise<void> {
  return new Promise((resolve) =>
    setTimeout(resolve, RETRY_DELAY_MS + Math.floor(Math.random() * RETRY_DELAY_MS)),
  );
}

export interface ResilientUserResult {
  user: User | null;
  /**
   * True when `user` came from the LOCAL session because the auth server was
   * unavailable after a retry. Callers may log this; they should still treat
   * `user` as signed-in (RLS remains the enforcement layer).
   */
  degraded: boolean;
}

/** Structural client type for the password sign-in retry helper below. */
export interface PasswordSignInClientLike {
  auth: {
    signInWithPassword(credentials: { email: string; password: string }): Promise<{
      data: { user: User | null; session: unknown };
      error: AuthErrorLike | null;
    }>;
  };
}

const SIGN_IN_BACKOFF_BASE_MS = 350;

/**
 * Per-attempt cap + total budget for the retry loop. The server client's
 * fetch override aborts at 10s — three of those plus backoff (~32s) is far
 * too long to hold a gate submission open. Each attempt is raced against a
 * shorter deadline (the underlying request keeps running; we just stop
 * waiting), and no new attempt starts once the total budget is spent.
 */
const SIGN_IN_ATTEMPT_TIMEOUT_MS = 5_000;
const SIGN_IN_TOTAL_BUDGET_MS = 12_000;

type SignInResult = {
  data: { user: User | null; session: unknown };
  error: AuthErrorLike | null;
};

const SIGN_IN_TIMEOUT_RESULT: SignInResult = {
  data: { user: null, session: null },
  // Shaped as a transient error so the retry loop treats a slow auth server
  // exactly like an unreachable one.
  error: { name: 'AuthRetryableFetchError' },
};

function raceAttempt(attempt: Promise<SignInResult>): Promise<SignInResult> {
  return Promise.race([
    attempt,
    new Promise<SignInResult>((resolve) =>
      setTimeout(() => resolve(SIGN_IN_TIMEOUT_RESULT), SIGN_IN_ATTEMPT_TIMEOUT_MS),
    ),
  ]);
}

/**
 * signInWithPassword() with retry on transient auth-server failures.
 *
 * The demo gates sign every visitor into a shared account SERVER-SIDE, so all
 * sign-ins reach Supabase from Vercel's shared egress IPs — a mass-send burst
 * can trip the per-IP sign-in rate limit even though each visitor only signed
 * in once. A 429/5xx/network failure here is congestion, not a wrong password:
 * retry up to `attempts` times with jittered exponential backoff before giving
 * up. Non-transient errors (bad credentials, disabled user) return immediately.
 */
export async function signInWithPasswordResilient(
  supabase: PasswordSignInClientLike,
  credentials: { email: string; password: string },
  attempts = 3,
): Promise<SignInResult> {
  const startedAt = Date.now();
  let last = await raceAttempt(supabase.auth.signInWithPassword(credentials));
  for (let attempt = 1; attempt < attempts; attempt++) {
    if (last.data.session || !isTransientAuthError(last.error)) return last;
    if (Date.now() - startedAt >= SIGN_IN_TOTAL_BUDGET_MS) return last;
    const backoff = SIGN_IN_BACKOFF_BASE_MS * 2 ** (attempt - 1);
    await new Promise((resolve) =>
      setTimeout(resolve, backoff + Math.floor(Math.random() * backoff)),
    );
    last = await raceAttempt(supabase.auth.signInWithPassword(credentials));
  }
  return last;
}

/**
 * getUser() that only returns `user: null` when the auth server actually
 * rejected the session (or there is no local session at all) — never because
 * the auth server was briefly unreachable.
 */
export async function getUserResilient(
  supabase: AuthClientLike,
  options: { retryTransient?: boolean } = {},
): Promise<ResilientUserResult> {
  const first = await readUser(supabase);
  if (first.data.user) return { user: first.data.user, degraded: false };
  if (!isNotASessionVerdict(first.error)) return { user: null, degraded: false };

  if (options.retryTransient !== false) {
    await jitteredDelay();

    const second = await readUser(supabase);
    if (second.data.user) return { user: second.data.user, degraded: false };
    if (!isNotASessionVerdict(second.error)) return { user: null, degraded: false };
  }

  // Auth server still unavailable — fall back to the locally-stored session.
  // getSession() reads the cookie without a verification round-trip; if there
  // is no session cookie the user really is signed out.
  //
  // Suppress auth-js's "could be insecure" console.warn for this DELIBERATE
  // unverified read (it would flood Vercel logs with red herrings during the
  // exact burst incidents this fallback exists to survive). Private flag —
  // guarded so a library upgrade that removes it just brings the warn back.
  try {
    (supabase.auth as { suppressGetSessionWarning?: boolean }).suppressGetSessionWarning = true;
  } catch {
    // Non-fatal: worst case the warn logs.
  }
  // `getSession()` is documented as a local cookie read, but supabase-js will
  // attempt a token REFRESH when the stored access token has expired — and a
  // refresh is a network call to the very auth server we already know is
  // unreachable. So the last line of the degraded fallback could throw the
  // exact error the fallback exists to absorb, and it was not guarded.
  //
  // In middleware that is not a local failure. Middleware runs in front of
  // EVERY request, so an escaping AuthRetryableFetchError takes down the whole
  // site — including the marketing pages and the login screen, which need no
  // auth at all. That is what happened on 2026-07-29: a degraded Supabase
  // project produced 292 `AuthRetryableFetchError: The operation was aborted
  // due to timeout` errors on `/middleware` across nine hours, and
  // helmsportslabs.com stopped serving anything.
  //
  // Treating an unreadable session as "no session" is the right trade. It is
  // strictly better than a total outage, and it is not a security relaxation:
  // returning null only ever DENIES access. `degraded: false` is deliberate —
  // we could not read a session at all, so there is no local identity to carry
  // forward, and callers must not be told there is one.
  let session: { user: User; access_token?: string } | null;
  try {
    ({ data: { session } } = await supabase.auth.getSession());
  } catch {
    return { user: null, degraded: false };
  }
  const user = localSessionLooksAuthentic(session) ? session!.user : null;
  return { user, degraded: user !== null };
}

/** The identity a verified access token carries: what middleware and page gates read. */
export type ClaimsUser = Pick<User, 'id' | 'email' | 'app_metadata' | 'user_metadata' | 'last_sign_in_at' | 'role'>;

/** The subset of Supabase JWT claims read here (auth-js `JwtPayload`). */
export interface AccessTokenClaims {
  sub?: string;
  email?: string;
  role?: string;
  iat?: number;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
  /** One entry per way this session authenticated; `timestamp` is seconds since the epoch (RFC 8176 allows bare strings). */
  amr?: Array<{ method?: string; timestamp?: number } | string>;
  is_anonymous?: boolean;
}

export interface ClaimsAuthClientLike extends AuthClientLike {
  auth: AuthClientLike['auth'] & {
    getClaims?: () => Promise<{ data: { claims: AccessTokenClaims } | null; error: AuthErrorLike | null }>;
  };
}

/**
 * The user a verified access token describes. `last_sign_in_at` is when THIS session signed in (the latest `amr`
 * timestamp), which is what the idle gate's "fresh login" check means; the token's `iat` is the fallback.
 */
export function userFromClaims(claims: AccessTokenClaims): ClaimsUser | null {
  if (!claims?.sub) return null;
  const signedInSec = Math.max(0, ...(claims.amr ?? []).map((a) => (typeof a === 'object' && typeof a?.timestamp === 'number' ? a.timestamp : 0)));
  const sec = signedInSec > 0 ? signedInSec : claims.iat;
  return {
    id: claims.sub,
    email: claims.email,
    role: claims.role,
    app_metadata: (claims.app_metadata ?? {}) as User['app_metadata'],
    user_metadata: claims.user_metadata ?? {},
    last_sign_in_at: typeof sec === 'number' ? new Date(sec * 1000).toISOString() : undefined,
  };
}

/**
 * Who is signed in, verified WITHOUT a round trip to the auth server.
 *
 * Production signs access tokens with an asymmetric key (ES256), so `getClaims()` checks the token's signature
 * locally against the project's public keys (fetched once and cached by auth-js), and refreshes an expired token
 * first. That removes the per-request `getUser()` call that sent every page load through Vercel's shared egress IPs
 * into the auth server's per-IP rate limit, the root of the 2026-06-11 mass-logout and the 2026-07-29 outage.
 *
 * What it does not see: a session revoked on the server before its access token expires (at most `jwt_expiry`,
 * one hour). So it is for gates and page loads. Anything that changes data keeps `getUserResilient`, and RLS
 * verifies the token on every query either way.
 *
 * Falls back to `getUserResilient` when the client has no `getClaims` (older clients, test doubles) or when the
 * token could not be checked for a reason that is not a verdict on the session (keys unreachable, auth server down).
 */
export async function getUserFromClaimsResilient(
  supabase: ClaimsAuthClientLike,
  options: { retryTransient?: boolean } = {},
): Promise<{ user: ClaimsUser | null; degraded: boolean }> {
  const getClaims = supabase.auth.getClaims;
  if (typeof getClaims !== 'function') return getUserResilient(supabase, options);
  let result: Awaited<ReturnType<NonNullable<ClaimsAuthClientLike['auth']['getClaims']>>>;
  try {
    result = await getClaims.call(supabase.auth);
  } catch {
    return getUserResilient(supabase, options);
  }
  const user = result?.data?.claims ? userFromClaims(result.data.claims) : null;
  if (user) return { user, degraded: false };
  // No token at all, or a token the auth server ruled invalid: signed out.
  if (!result?.error || !isNotASessionVerdict(result.error)) return { user: null, degraded: false };
  return getUserResilient(supabase, options);
}
