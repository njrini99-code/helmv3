# P001-shell — Changelog

## 2026-12-01 — Report a problem

```text
Design package: none (draft spec docs/clubhouse/phone/report-problem.md, no owner board)
PR/commit:      agent/report-problem
Contract IDs:   CH-1912, CH-1005 (catalog/shell.md)
Actions:        none new (Sentry user feedback, no server action)
Data impact:    none (nothing written to the database)
Held items:     none
```

### Changed

- The desk's account menu (sidebar foot) and the phone's account sheet list
  "Report a problem" under Help; the command palette offers it as an action
  ("report", "bug", "wrong", "broken"). Each opens one shell sheet
  (`ReportProblemHost`, mounted by `ClubhouseFrame`): one field, "What went
  wrong?", Send and Cancel. States: empty (Send off), sending, sent (closes,
  toast "Report sent"), didn't send or offline (CH-1005: words kept, Try again).
- The report goes to Sentry as user feedback with `ui: clubhouse`, the role,
  the Bridge page and route key, and the last 12 trail steps; no name, email or
  contact field, emails in the text masked, capped at 2000 characters.

### Why

- The owner asked on 2026-12-01 for a way to catch what telemetry can't see: a
  wrong number, a confusing screen, a tap that "didn't work".

### Verification

- Playwright WebKit (W), local dev on the preview fixtures, Sentry ingest
  intercepted (nothing reached Sentry): phone 390 account sheet entry, empty,
  typed, sent toast, failed (500) then Try again, Reduce Motion (`ch-fade`);
  desk 1440 account menu entry and centred sheet. The captured envelope had the
  tags, the trail and the masked email, and no user or contact field.
- `report-problem.test.ts`, `report-problem-sheet.test.tsx`.
