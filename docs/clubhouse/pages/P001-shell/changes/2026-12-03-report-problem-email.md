# P001-shell — Changelog

## 2026-12-03 — Report a problem also emails the owners

```text
Design package: none (draft spec docs/clubhouse/phone/report-problem.md)
PR/commit:      agent/report-problem-email
Contract IDs:   CH-1912, CH-1005 (catalog/shell.md)
Actions:        emailProblemReport (data/report-problem.ts, 'use server', withAdminObserved)
Data impact:    none (an email to the owners; nothing written to the database)
Held items:     none
```

### Changed

- Send on Report a problem now sends the report two ways at once: Sentry user
  feedback, as before, and an email to the owners through the ops transport.
  Either landing closes the sheet with "Report sent"; only both failing shows
  CH-1005. The sheet's words and promise ("Never your name or email") are
  unchanged, and the email keeps it.

### Why

- Sentry was out of quota and storing nothing, so reports were lost.

### Verification

- `report-problem-sheet.test.tsx` (Sentry refused and email sent is sent; the
  email failing never stops Sentry), `data/__tests__/report-problem.test.ts`,
  `lib/__tests__/report-problem-email.test.ts`.
