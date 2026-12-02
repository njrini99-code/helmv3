# P001-shell — Changelog

## 2026-12-02 — a keydown with no key is ignored

```text
Design package: none (production bug fix)
PR/commit: fix/quick-chat-keyless-keydown
Contract IDs: none new
Actions: none
Data impact: none
Held items: none
```

### Changed

- The Quick Chat ⌘J / Ctrl+J listener returns early when the keydown carries no
  `key`, before reading it. `quick-chat-key.test.tsx` dispatches one for a coach.
- The command layer's `interpretKey` does the same: a keyless keydown does
  nothing and leaves a pending G as it was. `shortcuts.test.ts` covers it.

### Why

Chrome autofill and password managers send a plain `Event('keydown')` with no
`key`. On 1 Dec 2026 a coach on the Recruiting page picked a saved entry and
the Quick Chat listener threw `Cannot read properties of undefined (reading
'toLowerCase')`.
