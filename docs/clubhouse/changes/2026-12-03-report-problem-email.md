# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Report a problem: the owners' email

```text
Design package: none
PR/commit:      agent/report-problem-email
Contract IDs:   CH-1912, CH-1005
Actions:        emailProblemReport (data/report-problem.ts)
Data impact:    none
Held items:     none
```

### Changed

- `data/report-problem.ts` (new, `'use server'`): `emailProblemReport` reads
  the signed-in user and their golf role, refuses a signed-out caller, checks
  the text (empty, over 2000), holds ten an hour per user (`checkRateLimit`),
  masks the words and steps, and emails the owners with `sendOpsAlert` (the
  admin alert address, `OPS_DIGEST_TO`). No name, no email, no Reply-To. A
  profile read that fails still sends, as "Unknown role". Every failure is a
  result, never a throw; a missing ops config or a Resend refusal is logged
  with a reason code only.
- `lib/report-problem-email.ts` (new): the shared limits and masking
  (`REPORT_MAX`, `reportMessage`, `reportSteps`) and `buildProblemReportEmail`
  (subject, plain text and escaped HTML). `lib/report-problem.ts` takes its
  limits and masking from here.
- `lib/suggestion.ts`: exports `oneLine`, `sentAtUtc` and `PLATFORM_LABEL` for
  the report email.
- `shell/ReportProblem.tsx`: Send runs the Sentry send and the email side by
  side; either landing is sent (toast), both failing is CH-1005.

### Why

- Sentry's free quota ran out on 2026-11-19, so reports reached no one. The
  email gets every report to the owners whatever Sentry does.

### Verification

- `data/__tests__/report-problem.test.ts`,
  `lib/__tests__/report-problem-email.test.ts`,
  `lib/__tests__/report-problem.test.ts`, `report-problem-sheet.test.tsx`
  (Resend and the action faked: nothing is sent).
