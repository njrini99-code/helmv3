# Shared lib — Changelog

## 2026-12-11 — chReport keeps a Supabase error object's code and message

```text
Design package: none (health routine, Bridge f7e01ba3)
PR/commit: agent/health-20261211-1246
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `lib/track.ts`: `chReport` turns a value that is not an `Error` into one with
  `describeError` (as `chLogServer` already does), not `String()`. A real
  `Error` and a string are reported as before.

### Why

- The player class-day store (`lib/use-class-day.ts`, store `me`) reports the
  `error` of a supabase-js RPC result, which is a plain object. `String()` of it
  filed "Client error: [object Object]" (Bridge f7e01ba3, Sentry
  JAVASCRIPT-NEXTJS-1NH, 2026-12-11 16:45Z), with no code or message to act on.

### Verification

- `src/clubhouse/lib/__tests__/track-report-object.test.ts` fails on `main` (2 of
  4: both object cases read "[object Object]") and passes with the change. The
  full unit suite, `preflight` and `npm run clubhouse:check` pass. Nothing on
  screen changes, so it was not opened in a browser.
