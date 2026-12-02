# P001 — Changelog

## 2026-12-02 — An error nothing catches counts as a failure

```text
Design package: none (Bridge tracking gap: a written error, a clean session)
PR/commit: fix/bridge-count-uncaught-errors
Contract IDs: 10618 (CH-1955, new)
Actions: none
Data impact: none (no migration; the route and its tables are unchanged)
Held items: none
```

### Changed

- `shell/use-signals.ts`: while signals are on, the shell sets a reporter for
  the window handlers (`src/lib/observability/uncaught-error-signal.ts`). An
  error no part of the page catches (a tap or key handler, a timer, a promise)
  now queues a failure signal, CH-1955, and the row the handlers write for it
  carries that signal, so the Bridge stamps the row rather than writing a
  second.
- `src/lib/error-logging.ts`: the handlers count only what they write as an
  error. Browser noise, a crawler, the same error again in the tab, a chunk
  that didn't load and a dropped request are no failure of the session.
- Catalog: CH-1955 in the shell's 19xx rows, category 6 (Server / system
  error), Bridge ID 10618.

### Why

On 1 Dec 2026 a coach's Recruiting page threw from a keydown listener. The
handlers wrote the error, but the Bridge session showed no failures, because
only the error boundaries told the signal queue about a failure.
