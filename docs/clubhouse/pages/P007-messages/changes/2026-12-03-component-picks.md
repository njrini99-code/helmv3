# P007 — Changelog

## 2026-12-03 — Holding a conversation previews it, and it stays unread

```text
Design package: ~/helm-audit-runs/2026-12-03-design-options/component-behaviour.json (CB-4 A)
PR/commit: agent/component-picks (stacks on #2754)
Contract IDs: CTL-P007-153 (new: the preview, which opens the conversation)
Actions: none (no read action runs)
Data impact: none: no read receipt, no last_read_at, no device mark
Held items: none
```

### Changed

- `inbox/ConvPreview.tsx` (new): `previewMessages` picks what the preview shows
  from what the device already holds: the thread's cached page when it is as new
  as the row (the newest three), else the row's last message alone; nothing
  known, no preview. `convPreview` builds it.
- `inbox/ConvRow.tsx`, `inbox/row-menu.tsx`: on the phone the row's long press
  (still `CTX_HOLD_MS`, 500 ms) raises the preview above the row with the
  menu. A right click, a keyboard and the VoiceOver key open the menu alone.
- `overlays/GlassMenu.tsx`: the `preview` slot. It is a key named "Open
  conversation with …", described by its messages and "Still unread."; a tap
  opens the thread (which is what marks it read). Escape, the scrim and a pick
  close it with the menu. It rises from 0.92 on the quick beat, ease-out, and
  only fades under Reduce Motion.
- `styles/messages-overlays.css`: `.ch-mso-pv`, the menu's glass, up to 420px
  wide and 240px tall, the newest message kept at its foot.
- The Undo toast's ring (CB-1, `ui/Toast.tsx`, `styles/ui.css`) shows on the
  Messages pill too; it sits in the Undo key, so the pill needs no rule of its
  own.

### Why

- Owner pick CB-4 (3 Dec 2026). Business rule: opening the preview never
  writes read receipts or `last_read_at`.

### Verification

- `src/clubhouse/screens/messages/inbox/__tests__/conv-preview.test.tsx` holds
  the row 500 ms, sees the preview, presses Escape, and asserts that
  `markGolfMessagesAsRead`, `setRead` and `select` never ran and the unread dot
  and the device mark are unchanged.
- Not checked on a device: the preview's placement under a real keyboard-less
  phone layout and its feel.
