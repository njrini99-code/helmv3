---
paths:
  - "e2e/**"
  - "playwright*.config.ts"
  - "scripts/clubhouse/**"
  - "scripts/phone/**"
  - "src/clubhouse/**"
---
# Which browser, for what
Name the tier of every measurement: **W** Playwright WebKit (`iPhone 17 Pro` preset; the default for
phone layout), **S** real Safari or the Simulator (fonts, blur, safe areas, keyboard), **D** Nick's
iPhone (anything about smoothness or feel), **C** Chromium (traces, Lighthouse, heap; desktop 1440x932).
- Sign in from a minted staging session (`node scripts/clubhouse/audit/session.mjs`); never type a
  password. The Chrome DevTools MCP stays `--isolated`.
- Claude in Chrome drives Nick's own signed-in Chrome (tier C): fine for localhost, staging and previews.
  On production it only looks (no submits, saves, sends or deletes) unless Nick asks.
- Workflows: the `ux-check` skill. Tool details: the `helm-tools` skill.
