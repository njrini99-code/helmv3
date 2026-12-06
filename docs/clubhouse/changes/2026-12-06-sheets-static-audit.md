# Shared pieces: changelog

## 2026-12-06 — A static audit of every pop-up and form

```text
Design package: none (owner, 6 Dec 2026: "run as automated as a check on pop up screens and forms and find more inadequacies")
PR/commit:      agent/sheets-audit
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     not a gate: it reports candidates and fails nothing
```

### Changed

- `scripts/clubhouse/audit/sheets-static.mjs`, run as `npm run clubhouse:sheets-audit`: finds every Modal, FormSheet, ListSheet,
  PracticeSheet, ActionSheet and PhoneScreen in `src/clubhouse`, resolves the stylesheets' tokens for the phone in light and
  dark, and reports cards that sit within 1.12:1 of their sheet with no shadow or border (the New plan bug), half-height sheets
  with three or more fields, form text under 15px, controls under 44px and raw colours. Semantic tints (warning, danger, selected)
  and wells nested in a card are exempt. Run on the Practice stylesheet from before #2786, it flags `.ch-prc-pick`; on `main` it does not.
- `docs/clubhouse/QUALITY_TOOLING.md`: one row.

### Not done

- It approximates the cascade (rightmost compound, specificity then source order, pseudo-states skipped), so every row is a place to
  look. It does not see inline styles, JS-set values or a rule that a parent's `--ch-*` override changes. The painted truth is
  `contrast.mjs` on a phone.
- No screenshots (code only this week).

### Shared: small keys in a sheet

- `styles/ui.css`: on a phone, inside `.ch-modal` or `.ch-fsheet`, a `.ch-btn--sm` (not the icon key) is the callout role (15), 36 high, with a hit area that reaches 44. It was 13 and 30. Owner, 6 Dec 2026: "the words on the form and buttons are so tiny".
- The audit now reads sibling classes, hit-area pseudo-elements, interactive elements and the font shorthand with its longhand as one cascade, and keeps a reasoned list of items reviewed and left (`KNOWN_OK`). Raw colour is opt-in (`--raw`): the raw-colour ratchets own it.
