# P006 — Changelog

## 2026-12-03 — Calendar: a coach's Day and List rows say how many replies are still out (CAL-6 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-6 option A, owner pick
PR/commit:      agent/calendar-picks
Contract IDs:   61901 (section 19 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/model.ts`: `repliesOut` counts the invited who haven't answered (`rsvpCounts` over `e.people`, which
  leaves out players who have left) on an event that asks for replies, isn't cancelled and would still take one
  (`replyLock`: not started, not past its deadline).
- `CalendarPhone.tsx` (Day rows, and the day under Month) and `views.tsx` (`AgendaView`, the List on the phone and the
  desk): a coach's row ends with "4 to reply", tabular, amber on the event's own day and tertiary before it, with hidden
  words "4 replies still out" for VoiceOver. It takes the badge slot last, after a player's Reply, Cancelled, a change
  mark and Now (and an overlap in the List). Nothing when every reply is in, or when the replies read failed (CH-6205).
- `styles/calendar.css`: `.ch-calm-ev__out`, `.ch-ag__out` on the footnote role; they never wrap.

### Why

- The coach's phone rows showed time, title and place only; with no Summary on the phone, learning that 4 of 12
  haven't answered meant opening each event.

### Verification

- `screens/calendar/__tests__/replies-out.test.tsx` (the count's rules; the Day row's figure, its amber on the day and
  its hidden words; the List row; a failed replies read).
- Screenshots: none taken (code-only session, no dev server or browser). "12 to reply" at the largest text size at 390
  is not checked in a browser.
