# P007 — Changelog

## 2026-12-03 — Messages: who reacted grows from its badge, badges move only on a real change

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `overlays/bubble-actions.tsx`: the who-reacted card is a popover on `chMenuMotion`, its transform origin at the badge's centre. A reaction badge pops only when its reaction is new since the row drew (`useChangedValue` on the set of reactions), never on a re-mount, a count change or a reorder.
- `ui/SwipeRow.tsx` (shared): the action plate spans the row under the content and the content's translate alone reveals it; no width is laid out per frame (F6).
- Round 2: a done toast shown as the Messages pill holds 3 s (was 1.7 s, gone before the eye arrived; `PILL_DONE_MS` in `ui/Toast.tsx`).
- Round 3 (S2/B4): the reads nothing on screen waits for (whether a conversation can be hidden, the open thread's mute and members, the one-time pin import) start through `chAfterArrival`, once a pushed or popped page has landed; the inbox and the thread draw at once as before.

### Why

- Motion audit 2026-12-03 (lane 4: L5, task 7, F6).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
