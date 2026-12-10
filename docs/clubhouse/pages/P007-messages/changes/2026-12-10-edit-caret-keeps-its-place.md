# P007 — Changelog

## 2026-12-10 — A letter typed the moment Edit opens stays where it was typed

```text
Design package: none (found by CI on the jsdom 31 branch)
PR/commit:      agent/jsdom-31 (#2823)
Contract IDs:   CH-7007 (its test caught it)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `thread/Composer.tsx`: Edit fills the field, then one frame later focuses it
  with the caret at the end. That frame used the old text's length, so a key
  typed before it moved the caret back in front of what was just typed: "Bus at
  6:15" plus " sharp" saved as "Bus at 6:15sharp". The frame now leaves the
  field alone when it already has focus (a key put it there), and otherwise puts
  the caret at the end of what the field holds.

### Why

- A slow machine widens that frame. The CH-7007 test failed this way on CI.

### Verification

- `screens/messages/__tests__/composer-v2.test.tsx`: the frame held back until
  after a typed key (fails without the fix, passes with it), and the frame with
  nothing typed (focus, caret at the end). `__tests__/messages.test.tsx` passes
  (152 tests across both files).
- Screenshots: none (a one-frame timing case).
