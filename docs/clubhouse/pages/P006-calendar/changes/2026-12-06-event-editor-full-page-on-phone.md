# P006 — Changelog

## 2026-12-06 — New event on a phone: the whole page, and text and keys you can read

```text
Design package: none (owner, 6 Dec 2026, iPhone screenshot: the pop-up should be more noticeable and take the whole page; it is choppy; the words on the form and buttons are tiny)
PR/commit:      agent/event-editor-phone
Contract IDs:   none (supersedes CB-2's medium detent, 3 Dec 2026)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/editor.tsx`: the editor no longer opens at medium. CB-2 (owner pick, 3 Dec) had it rest at half
  height so the day stayed in view, then lift to full height on the first tap in a field; that lift, with the footer
  counter-moving under it, is the likeliest "choppy". It now opens full height and stays there. Its dialog wears
  `ch-ed-sheet`; the footer note has its own class (`ch-ed__note`). `ui/Modal.tsx` keeps `mediumDetent` (shared,
  tested), now unused.
- `styles/calendar.css` (phone only): the sheet fills the screen below the status bar (`100dvh` less the top inset; every
  other sheet keeps 92dvh) and still shrinks above the keyboard (its own `body.keyboard-open` rule, since the sheet's
  rule would otherwise out-rank the shared one). Labels and the second-line help read the callout role, fields and the
  All day switch the body role, the title the title role; fields are 50 high, invite rows 52 with 22px ticks. The six
  types are a 3 x 2 grid of 48-high keys (icon over label) on the shared thumb instead of a 26px pill wrapping onto a
  second line. The footer is the note on its own line, then Cancel and Publish at 52 high across the page.
- Tests: `screens/calendar/__tests__/editor-phone-sheet-css.test.ts` (the phone rules by source) and a render check in
  `calendar.test.tsx` (the dialog wears the frame class and never rests at medium); the clash-line test lost its
  "medium fold" wording (the order it pins is unchanged).

### Why

- Owner, 6 Dec 2026: on a phone the pop-up was half a page, the form's words 13px, the keys small, and you "can't even
  see what you're doing".

### Not done

- Desk is unchanged. The date and time pickers' own sheets, and the Tournament section's fields, were not restyled.

### Verification

- Source and render tests pass; `check:changed`, `clubhouse:check`, `clubhouse:css` and the doc inventory: see the PR.
- Not seen on a screen (code only this week): the sheet's top edge under the status bar, the type grid's thumb across two
  rows, the footer over the home indicator and the sheet above the keyboard are all unverified until a phone look.
