# Clubhouse (cross-page) — Changelog

## 2026-12-01 — Send a suggestion: the action, the email and the platform getter

```text
Design package: none
PR/commit:      agent/send-suggestion
Contract IDs:   CH-1913, CH-1006
Actions:        sendSuggestion (data/suggestion.ts)
Data impact:    none
Held items:     none
```

### Changed

- `data/suggestion.ts` (new, `'use server'`): `sendSuggestion` reads the
  signed-in user with `createClient()` and `auth.getUser()`, their golf coach
  or player row and team, refuses a signed-out caller, trims the text and
  refuses it empty or over 2000, holds five an hour per user (`checkRateLimit`),
  and emails the owners with `sendOpsAlert`. Every failure is a result, never a
  throw; a missing ops config or a Resend refusal is logged with a reason code
  only.
- `lib/suggestion.ts` (new): the limits, the pattern checks on what the browser
  sends, and `buildSuggestionEmail` (subject, plain text and escaped HTML).
- `lib/signal.ts`: `readSignalPlatform()`, a read of the platform the signal
  layer already classifies.
- `src/lib/admin/digest/transport.ts`: `OpsAlert` takes an optional `replyTo`.

### Why

- Send a suggestion (P001 change of the same date).

### Verification

- `data/__tests__/suggestion.test.ts`, `lib/__tests__/suggestion.test.ts`,
  `transport.test.ts`.
