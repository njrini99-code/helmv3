# P001-shell — Changelog

## 2026-12-02 — LCP goes under the page the document loaded on

```text
Design package: none (Bridge measurement fix)
PR/commit: fix/bridge-lcp-landing-page
Contract IDs: none new
Actions: none
Data impact: new LCP signals only; rows already written stay as they were
Held items: none
```

### Changed

- `useChSignals` keeps the page and screen its vitals-taking mount first
  rendered on, and sends LCP under them rather than under the page the shell
  is on when web-vitals reports it. A back/forward-cache restore keeps the
  current page. INP and CLS are unchanged.
- `use-signals.test.tsx` covers a switch from Home to Roster before LCP is
  reported, and the front door's LCP now names the login page.

### Why

web-vitals settles LCP on the first click or key, in idle time after it. When
that click is on a link, the shell has moved to the next page by then, so a
slow load was charged to the page the user went to. On 1 Dec 2026 that made
Roster look slow for a UNC Wilmington coach.
