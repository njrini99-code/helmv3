# Clubhouse (cross-page) — Changelog

## 2026-12-01 — Report a problem: the send, the trail getter and FormSheet's focus fallback

```text
Design package: none
PR/commit:      agent/report-problem
Contract IDs:   CH-1912, CH-1005
Actions:        none new
Data impact:    none
Held items:     none
```

### Changed

- `lib/report-problem.ts` (new): `sendProblemReport` sends Sentry user feedback
  (`captureFeedback` with `includeReplay`) on a scope of its own, waits for
  Sentry's answer (`afterSendEvent`, 12 s at most) and resolves true or false,
  never throws. Feedback skips `beforeSend`, so a scope event processor does its
  work: the user down to the opaque id, no name or contact email, the address
  without its query, `redactEventPii`.
- `lib/signal.ts`: `readSignalTrail()`, a read-only copy of the last 12 trail
  steps.
- `ui/FormSheet.tsx`: an optional `fallbackFocus`, passed to
  `useDialogLifetime`, for a sheet whose opener shut as it opened. Every other
  FormSheet is unchanged.

### Why

- Report a problem (P001 change of the same date).

### Verification

- `report-problem.test.ts` (payload, masking, cap, scrub, refused, timeout, no
  client); WebKit check in the P001 entry.
