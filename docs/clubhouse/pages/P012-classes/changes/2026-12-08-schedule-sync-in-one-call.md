# P012 — Changelog

## 2026-12-08 — A schedule goes on, and comes off, the calendar in one call

```text
Design package: none (Bridge hourly watch, 8 Dec 2026, 6:17 to 6:27 PM ET, Guilford players on the iPhone app: a class sync about 5 s and up to 20 s, a class removal up to 7.5 s)
PR/commit:      agent/classes-fast
Contract IDs:   120902 (reserved to implemented), 121402 (unchanged, reserved)
Actions:        ACT-P012-SYNC-CALENDAR, ACT-P012-REMOVE-CLASS (Delete all classes), ACT-P012-IMPORT-SCHEDULE
Data impact:    none (no migration)
Held items:     none
```

### Changed

- `screens/classes/writes.ts`, `screens/classes/ClassesView.tsx`: putting several classes on the calendar (an import, a Retry sync) was one server call per class, run one after another (a page's server actions queue), each repeating the sign-in and team checks and the team's zone, and each re-rendering the Classes page because it revalidates the calendar. `writes.syncMany` sends them in one call (`syncClassesToCalendar`), and "Delete all classes" takes its classes off the calendar in one call (`removeClassesFromCalendar`). The page uses `syncMany` when the writes offer it; the preview and the tests' sets without it sync class by class, as before. A class with no start or end still comes off the calendar rather than going on it.
- Results stay per class, in order: a class that is not the caller's, or whose sync wrote no meetings, fails alone and is flagged as before. One call that fails outright flags every class in it, as a lost connection did one.
- 120902 (the import result: how many were saved, how many were already there and skipped, what reached the calendar) is `implemented`: a test names it and covers the skipped-classes line VERIFY listed as untested. The Bridge flagged the import's success outcome, which resolves to 120902, as a reserved code fired on the live build.

### Where the time went

- The Bridge's slow "class sync" is the calendar sync that runs in the background after an import or a save (CH-12403, "Adding them to your calendar…"), not the AI read. The AI read is a separate step the player waits on, because they review the rows before anything saves; it cannot be answered first and finished later without saving rows nobody checked. What was slow was one server call per class, one after another.
- A single "Remove class" (`classes.remove`) is unchanged: one call, one page re-render. Removals that took 7.5 s were most likely queued behind syncs of the same page (a page's server actions run one at a time); with a sync now one call, the queue is short. Not confirmed against the Bridge rows (the production read connector was not connected in this session).
- 120902 is the import's success outcome. The Bridge's flag was read from the graph, not from the flagged rows: `reserved-fired-actions.test.ts` holds every ending of every Classes action to an implemented row, and shows the check fails when 120902 is reserved.

### Limits and cost

- One sync call takes at most 20 classes and one removal call at most 40 (a call can write up to 400 events a class through the service role); the page sends a longer list in calls of that size.
- The day-only second read now also runs for an image that is not a schedule or has no days, because it starts with the first read: extra model spend on those uploads, in exchange for the wait being the slower read, not the sum.

### Not changed

- The AI read itself (a screenshot is still read by the model; the page still waits for it before the review). Its second, day-only pass now starts with the first instead of after it (`src/lib/golf/schedule-vision.ts`), so the wait is the slower of the two, not the sum.
- No motion code.

### Verification

- `calendar-sync-batch.test.ts` (10: one sign-in, one zone read, one revalidation, per-class refusal, no write for a caller who is not that player or team), `classes.test.tsx` (syncMany, one-call delete all, the import sent as one call, 120902), the vision tests (the two reads start together, a disagreement still blanks days). Not measured on a phone or a live load (the numbers above are the Bridge's).
