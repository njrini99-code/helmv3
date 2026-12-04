# P006 — Changelog

## 2026-12-03 — Subscribe opens Calendar; add one event from its peek (NA-5, NA-6)

```text
Design package: native-feel picks NA-5, NA-6 (owner, 2026-12-03, option A each)
PR/commit:      agent/native-calendar
Contract IDs:   CTL-P006-160 (Subscribe), CTL-P006-161 (Copy link beside New link); CTL-P006-084 kept
Actions:        GET /api/calendar/events/<id>/ics (new, read-only); getCalendarFeeds (existing, read once a session)
Data impact:    none (reads only)
Held items:     in the app, Subscribe and Add to Calendar need native pieces and an App Store build
```

### Changed

- `screens/calendar/editor.tsx` (`SubscribeSheet`): where Apple's Calendar
  answers a webcal link (Safari on an iPhone, an iPad, a Mac), each link's row
  leads with Subscribe, a full navigation to the `webcal:` link, with no
  haptic. Copy link moves beside New link and Remove. Elsewhere the row is as
  it was, and so is the app's: Capacitor keeps a webcal link on an allowed host
  (helmsportslabs.com) inside the WebView, so the app needs a native piece.
- `screens/calendar/add-to-calendar.ts` (new): the webcal and calendar-file
  helpers, the live-feed reading (a feed a calendar app read in the last seven
  days), and `offersAddToCalendar`.
- `screens/calendar/peek.tsx`: the event peek ends with Add to Calendar after
  Directions. It is a full navigation to the event's calendar file, on the web
  only, for an event still ahead, not cancelled, not a class, busy time or trip,
  and only when no live feed already carries it.
- `src/app/api/calendar/events/[id]/ics/route.ts` (new) and
  `src/lib/calendar/ical.ts` (`generateSingleEventCalendar`): the calendar
  file, with the calendar page's access, holding title, time and place only.
- `src/lib/native/capabilities.ts`: `calendarEventV1` in the union only (no
  build ships it, so no map entry).

### Why

- Owner picks NA-5 and NA-6: Calendar's own prompts instead of a copied link,
  and one event to Calendar without subscribing to everything.

### Verification

- `src/app/api/calendar/events/[id]/ics/__tests__/route.test.ts`: signed out
  401; a coach and a team player get the file; an invited player gets a
  meeting, an uninvited one 404; another team's event, a class meeting,
  someone on no team and a bad id are the same 404; no description, attendee
  or organizer in the file.
- `screens/calendar/__tests__/add-to-calendar.test.tsx` and
  `__tests__/calendar-feed-manage.test.tsx`. Not yet seen on a device: the
  Subscribe prompt and the event preview need an iPhone (Safari and the app).
