# P011 Rounds — Changelog

## 2026-12-03 — New round: a loading state that is the page, no write on open

```text
Design package: none (production audit 2026-11-15: PMAC-03, PMAC-04, PMAC-05)
PR/commit: #2725 (claude/round-entry-fixes)
Contract IDs: CH-11407 (same meaning, new drawing), CH-11007 (Start's refusal, now also when the live level can't be sent), CH-16660 to CH-16664 (unchanged copy)
Actions: setNextLiveShare is no longer called when setup opens; it is called on a change and, when needed, at Start
Data impact: one write fewer on every New round open (golf_round_live_prefs.next_share); no new read beyond next_share in the same row
Held items: none
```

### Changed

- `setup/RoundEntrySkeleton.tsx` (new, moved out of `RoundsSkeleton.tsx`): the
  loading state for `/golf/dashboard/rounds/new` (the route's `loading.tsx`, and
  `NewRound` before the device's day) is the setup page itself, drawn inert:
  the band, title and steps, the course card with Browse courses, Round details
  with each field's own empty control, the scorecard card and the dock. The
  four grey slabs it replaces had other heights, so the form jumped when it
  arrived (PMAC-03). Buttons are disabled; Browse courses keeps the lit look a
  control has before hydration (`data-ch-prehydrate`, as on Sign in).
- `setup/SetupPhoneChrome.tsx` (new): the skeleton hides the phone tab bar and
  goes immersive from the first frame, as setup does, so the bar no longer
  shows and then leaves.
- `setup/LiveShareField.tsx`: while the player's default is read, the field
  holds its place (`LiveShareWaiting`: the label, an empty three-part well and
  the lines under it) instead of drawing nothing and pushing the page down.
- `setup/LiveShareField.tsx`, `setup/RoundSetup.tsx`, `live/share-ports.ts`:
  opening setup writes nothing (PMAC-04). The field shows the practice default,
  which the database gives a new round when no setup choice is held. A change is
  written once, as it is made. Start first lets a change still on its way land,
  then sends the shown level only when the database holds a different choice
  (from a setup left without starting) or this page's choice is over 20 minutes
  old (the database keeps a held choice for 30). If that write fails, Start
  stops with CH-11007 and the round is not created at a level the player didn't
  pick. A change that is refused while Start waits on it stops Start the same
  way, rather than being retried at the refused level before the field has
  rolled back (review finding on #2725). `readPracticeShare` also reads
  `next_share` from the same row.
- Preview: `/clubhouse-preview/setup?state=loading` draws the skeleton, and the
  setup preview now has its fake live ports, so the live field shows there.

### Why

- PMAC-03: round entry drew 3 s of placeholder slabs (the server half was fixed
  on 2026-11-15, #2549); what was left was a skeleton that didn't match the page.
- PMAC-04: opening New round wrote the player's live-share level before any tap
  (WRITES-ON-OPEN row 15).
- PMAC-05: the default live-share label read as cut off at phone width. Block
  segmented padding was already cut to 8 px on main (#2586); this change measures
  it (below) rather than rewording the label.

### Verification

- Unit (vitest): `setup/__tests__/LiveShareField.test.tsx` (nothing written on
  open; each change once; Start's cases: nothing held, a different held choice,
  a matching one, a change in flight, a change in flight that is refused, a failed send, a qualifier, and a choice
  over 20 minutes old; the field holds its place while reading),
  `setup/__tests__/entry-skeleton-mirror.test.tsx` (new: the skeleton's outline,
  headings, field labels and choice counts equal the live page's; everything is
  inert; the phone chrome hooks run).
- Browser (Playwright, `e2e/clubhouse-round-entry.spec.ts`, in the Clubhouse UI
  check job): the loaded and loading previews' boxes (band, course, details, live
  field, scorecard, note, dock) are equal at 402 px (iPhone 17 Pro, WebKit) and
  1440 px (Chromium); the live field's three choices fit without clipping at 402
  and 375 px, at the default text size and at XXL. Screenshots are in the job's
  `clubhouse-ui-check` artifact.
