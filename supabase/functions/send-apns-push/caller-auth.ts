/**
 * Who may ask send-apns-push to deliver a push.
 *
 * Only our own server code may: the push goes out under the organisation's
 * Apple identity, so the anon key, a publishable key or a signed-in user's
 * session must never be enough.
 *
 * Production's server calls with the NEW secret key (`sb_secret_...`), which
 * is not a JWT. The first version of this gate only accepted a bearer JWT whose
 * `role` claim was `service_role` (the legacy key), so after v7 went live every
 * real push was answered 403 before Apple was asked (2026-11-30 02:00 UTC,
 * roster sweep, two pushes, 0-1 ms each). This accepts either form of the
 * server's own credential and still refuses everything else.
 *
 * Pure: headers and env come in as arguments so it can be tested in Node.
 */

export interface CallerAuthEnv {
  /** Value of SUPABASE_SECRET_KEYS: a JSON object of named `sb_secret_` keys. */
  secretKeysJson?: string | null;
  /** Value of SUPABASE_SERVICE_ROLE_KEY: the legacy service-role JWT. */
  legacyServiceRoleKey?: string | null;
}

type HeaderReader = { get(name: string): string | null };

function bearerOf(headers: HeaderReader): string {
  const auth = headers.get("Authorization") ?? "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

function jwtRole(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = (parts[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const claims = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof claims.role === "string" ? claims.role : null;
  } catch {
    return null;
  }
}

/** Constant-time string compare, so a wrong key leaks nothing by timing. */
function sameSecret(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function trustedServerKeys(env: CallerAuthEnv): string[] {
  const keys: string[] = [];
  if (env.secretKeysJson) {
    try {
      const parsed = JSON.parse(env.secretKeysJson) as unknown;
      if (parsed && typeof parsed === "object") {
        for (const value of Object.values(parsed as Record<string, unknown>)) {
          if (typeof value === "string" && value.startsWith("sb_secret_")) keys.push(value);
        }
      }
    } catch {
      /* malformed env: trust nothing from it */
    }
  }
  const legacy = env.legacyServiceRoleKey?.trim();
  if (legacy && jwtRole(legacy) === "service_role") keys.push(legacy);
  return keys;
}

/**
 * True when the caller presented the server's own credential: a secret key
 * (in `apikey` or as the bearer), the legacy service-role key, or a verified
 * JWT whose role is `service_role` (the platform's verify_jwt already checked
 * its signature before this runs).
 */
export function isServerCaller(headers: HeaderReader, env: CallerAuthEnv): boolean {
  const bearer = bearerOf(headers);
  if (bearer && jwtRole(bearer) === "service_role") return true;

  const presented = [headers.get("apikey")?.trim() ?? "", bearer].filter(Boolean);
  if (presented.length === 0) return false;
  const trusted = trustedServerKeys(env);
  return presented.some((p) => trusted.some((t) => sameSecret(p, t)));
}

function kindOf(value: string): string {
  if (!value) return "none";
  if (value.startsWith("sb_secret_")) return "secret_key";
  if (value.startsWith("sb_publishable_")) return "publishable_key";
  const role = jwtRole(value);
  if (role !== null) return `jwt:${role}`;
  return value.split(".").length === 3 ? "jwt:unreadable" : "other";
}

/**
 * What kind of credential a refused caller sent, for the function log. Never
 * includes any part of a key or token, only its type.
 */
export function describeCaller(headers: HeaderReader, env: CallerAuthEnv): {
  bearer: string;
  apikey: string;
  trustedKeyCount: number;
} {
  return {
    bearer: kindOf(bearerOf(headers)),
    apikey: kindOf(headers.get("apikey")?.trim() ?? ""),
    trustedKeyCount: trustedServerKeys(env).length,
  };
}
