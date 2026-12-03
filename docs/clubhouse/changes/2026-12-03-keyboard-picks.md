# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Drafts kept on the device, and a Done key over notes boxes in the app

```text
Design package: /Users/ricknini/helm-audit-runs/2026-12-03-design-options/input-keyboards.json (KB-3, KB-4, KB-5, option A; owner picks)
PR/commit:      agent/keyboard-picks (stacks on agent/clubhouse-input-keyboards, #2755)
Contract IDs:   none new (P006, P016 section 12 prose)
Actions:        none
Data impact:    none (localStorage on the device only; nothing reaches the server)
Held items:     none
```

### Changed

- `lib/use-local-draft.ts` (new): a form's draft kept in this device's localStorage under
  `ch-draft:v1:<user id>:<scope>:<record>`, read after mount, dropped after a week, every storage failure read as "no
  draft". No user id (outside the shell): nothing is kept.
- `shell/context.tsx`: the shell hands down the signed-in user id (`useClubhouseUserId`), set in `ClubhouseFrame`.
- `lib/sign-out.ts`: `chEndSession`, which every sign-out goes through, removes every draft on the device.
- `ui/DraftOffer.tsx` (new): the offer at the top of a form ("Pick up where you left off?", Continue / Start over) in
  the inset well, and the quiet "Draft kept on this device · 2:41 PM" line. Styles in `styles/controls.css`.
- `ui/Input.tsx`: a `Textarea` whose Return adds a line (`kind="notes"`) carries `data-keyboard-done-bar`, which
  `src/lib/utils/capacitor.ts` reads to show the system accessory bar (‹ › Done) in the iOS app (KB-5). BaseballHelm's
  textareas carry no such attribute and are unchanged.

### Why

A closed tab, a locked phone or an iOS web-view kill lost everything typed, and the "Leave without saving?" question
never sees those. In the app a notes box had no key that puts the keyboard away.

### Verification

- `lib/__tests__/use-local-draft.test.tsx` (11), `src/lib/utils/__tests__/capacitor-accessory-bar.test.ts` (BaseballHelm
  unchanged both ways), `ui/__tests__/input-keyboard.test.tsx` (the attribute on notes only).
- Screenshots: none (code only, no browser on this pass). The Done bar needs the iOS app to confirm; not checked on a
  device.
