# P006 — Changelog

## 2026-12-03 — Calendar: the phone says what needs you this week, under the month (CAL-1 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-1 option A, owner pick (amends D-22)
PR/commit:      agent/calendar-picks
Contract IDs:   60406 (section 04 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `inspector.tsx`: the Summary's "Needs attention" section is `NeedsAttention` (the desk's Summary renders it as before,
  three replies then "N more"); `attentionLine` says it in one line from `attentionOf`, the same source: "1 overlap · 9
  replies pending this week" for a coach, "2 events need your reply" for a player (their own owed replies only), null
  when nothing is due, and "Replies didn't load" (beside any overlaps) when the replies read failed, never "caught up".
- `CalendarPhone.tsx`: the line sits under the title, amber ink on its tint, with a chevron; a tap opens the list.
- `Calendar.tsx`: the phone's Needs attention sheet renders `NeedsAttention` with every row; a row closes it and opens its
  event or overlap. Silent (D-70).
- `styles/calendar.css`: `.ch-calm-attn` (footnote role, 44px tall, wraps at large text).

### Why

- The desk's Summary says what needs attention this week; the phone never rendered it, so a coach found a clash only on
  the day that had it, and pending replies only by opening each event.

### Verification

- `screens/calendar/__tests__/attention-line.test.tsx` (the coach's and player's lines, cancelled and next week left
  out, the failed read; on the phone the line, its sheet and a row opening its event; a player's line and none when due
  is nothing).
- Screenshots: none taken (code-only session, no dev server or browser). The sheet's rows at 390 and at the largest
  text size are not checked in a browser.
