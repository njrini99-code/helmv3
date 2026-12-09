# INC-2026-12-07: a transient Google token 500 fails the whole Gmail reply ingest

- Feature: `crm_outreach`
- Surface: `cron.ingest_gmail_replies` (GET /api/cron/ingest-gmail-replies)
- Fingerprints: `9a6ca58c` (/admin/errors/9a6ca58c), `5d9ca21a` (/admin/errors/5d9ca21a, the job-log wrapper `Cron failed: ingest-gmail-replies`, REGRESSED 2026-12-08 after a 2026-09-19 rule-A resolve)
- Status: fixed on branch agent/health-20261209-0203 (desktop health routine, 2026-12-09); awaiting merge and deploy
- First seen: 2026-12-07T13:20Z (9a6ca58c)
- Last seen: 2026-12-08T20:20Z; 2 occurrences of each fingerprint (1 in the 24h before 2026-12-09T02:05Z)

## Symptom

Two hourly runs of the ingest-gmail-replies cron failed outright (status
`failed`, `ingest failed`), each writing two error rows to the Bridge:
`Gmail read token exchange failed (500): {"error": "internal_failure"}` and
`Cron failed: ingest-gmail-replies`. The next hourly run succeeded both times, so
no reply was lost (the windows overlap and message ids are UNIQUE), but each one
put an error on the Bridge.

## Root cause

`getReadToken()` in `src/lib/crm/gmail-read.ts` posts the service-account JWT to
`https://oauth2.googleapis.com/token` once and throws on any non-2xx. Google
occasionally answers that endpoint with a bare 500 `internal_failure`. The
message reads (`gmailGet`) already retry 429/5xx with a 250 ms / 1 s backoff
(added after a 2026-08-19 `backendError`); the token exchange in front of them
did not, so one transient 500 failed the run.

Not a provider_* account fault: the credential is valid (every other hourly run
in the same 48h succeeded with the same key); the 500 is Google-side and
transient.

## Fix

The token exchange retries the same statuses as `gmailGet` (429 and 5xx, plus
transport errors) with the same `GMAIL_RETRY_DELAYS_MS` backoff. A 4xx (scope not
granted on the DWD client) still throws on the first response, unchanged.

## Regression tests

- src/lib/crm/__tests__/gmail-read-token-retry.test.ts: a 500 then a 200 resolves; a persistent 500 gives up after 3 attempts and names the status; a 403 is not retried.

## Replay

- replay/manifests/gmail-token-exchange-retry-2026-12-09.yml
