# P001-shell — Changelog

## 2026-12-03 — Report a problem: a slow email no longer holds the sheet

```text
Design package: none (draft spec docs/clubhouse/phone/report-problem.md)
PR/commit:      agent/report-problem-email-timeout
Contract IDs:   CH-1912, CH-1005 (catalog/shell.md)
Actions:        none (client wait only)
Data impact:    none
Held items:     none
```

### Changed

- `lib/report-problem.ts`: `firstDelivered` waits on the Sentry send and the
  owners' email together. It is true as soon as one lands, and false once both
  have failed or 12 seconds (`REPORT_TIMEOUT_MS`) have passed. A send still
  under way keeps going.
- `shell/ReportProblem.tsx`: Send uses it in place of waiting for both sends.

### Why

- Review of the email change (2026-12-03): the email had no time limit, so a
  stalled email held the sheet on "Sending…", which can't be closed, even
  after Sentry had taken the report.

### Verification

- `lib/__tests__/report-problem.test.ts` (`firstDelivered`) and
  `report-problem-sheet.test.tsx`: a hung email with Sentry landing closes the
  sheet at once; neither answering lets go after 12 seconds with the words
  kept. Both sheet tests fail on the code before this change.
