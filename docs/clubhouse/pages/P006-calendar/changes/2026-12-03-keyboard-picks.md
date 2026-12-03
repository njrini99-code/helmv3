# P006-calendar — Changelog

## 2026-12-03 — A new event's draft keeps itself, and offers itself back

```text
Design package: /Users/ricknini/helm-audit-runs/2026-12-03-design-options/input-keyboards.json (KB-4, option A; owner pick)
PR/commit:      agent/keyboard-picks (stacks on #2755)
Contract IDs:   none new (section 12 prose)
Actions:        none
Data impact:    none (the draft lives on the device only)
Held items:     none
```

### Changed

- `editor.tsx` (form state only; the sheet-opening code is CB-2's): a plain New event keeps its fields as a draft per
  coach and team while it is typed, and says "Draft kept · not sent to anyone until you publish" under the notes. The
  next New event opens with "Pick up your draft?" (the title and day; Use draft, Start fresh). Publishing, Start fresh
  and Discard forget it. Edits, Duplicates, moved blocks, reopened publishes and seeded plans keep none; the tournament
  details are not kept.

### Why

An interruption that killed the web view lost the event and its notes, the part that took longest.

### Verification

- `screens/calendar/__tests__/new-event-draft.test.tsx` (5); `calendar-keyboards.test.tsx` passes.
- The line sits under the notes rather than under Publish, to stay out of the editor's footer while CB-2 changes the
  sheet. Screenshots: none (code only).
