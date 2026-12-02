# Clubhouse (cross-page) — Changelog

## 2026-11-29 — A link key can take the page's place in the history

```text
Design package: none
PR/commit:      fix/signup-back-after-finish
Contract IDs:   none new
Actions:        none new
Data impact:    none
Held items:     none
```

### Changed

- `ui/Button`: a key with `href` takes `replace`, which hands it to Next's `Link`. The page it opens takes this page's
  place in the history, so Back skips this page. For a flow that is over: sign-up's finished screens use it
  (P015, 2026-11-29-signup-back-after-finish).

### Why

- Back from a page opened off sign-up's finished screen returned into a finished sign-up.

### Verification

- Every key that does not pass `replace` renders as before (`replace` is undefined, Next's default push).
