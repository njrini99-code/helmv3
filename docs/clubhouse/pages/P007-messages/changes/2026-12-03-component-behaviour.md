# P007 — Changelog

## 2026-12-03 — A thread is a log; a held message waits the shared long press

```text
Design package: none (component behaviour audit, constitution Article XVII)
PR/commit: agent/clubhouse-component-behaviour
Contract IDs: CH-7601, CH-7704 (behaviour only)
Actions: none
Data impact: none
Held items: none
```

### Changed

- `thread/ThreadScroller.tsx`: the thread is `role="log"` (still polite,
  additions only), so VoiceOver names it as a conversation.
- `overlays/bubble-actions.tsx`: `HOLD_MS` is `CH_LONG_PRESS_MS` (500 ms; it was
  450), the same hold as a row's menu and a peek. Its 8 px slop is unchanged.
- `NotifyAnyway.tsx` follows `PEEK_HOLD_MS`, so Send's long press is 500 ms too.
- `styles/messages.css`: the toast pill keeps an error toast's X (an error has no
  timer, so without it only a swipe closes it).

### Why

- Shared component behaviour audit (2026-12-03): rows L3, M4 and T9 failed on
  the code before this change.

### Verification

- `shell/__tests__/live-regions.test.tsx` (L3), `ui/__tests__/behaviour-menus.test.tsx`
  (M4), `ui/__tests__/behaviour-toast.test.tsx` (T9);
  `class-awareness-messages.test.tsx` now times the hold by `CH_LONG_PRESS_MS`.
