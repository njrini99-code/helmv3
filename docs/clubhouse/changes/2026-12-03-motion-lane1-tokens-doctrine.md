# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Motion lane 1: a compositor-safe settle, two curves, earned-change primitives, the haptic map

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 1; decisions in its section 11)
PR/commit:      agent/motion-train
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-motion-settle, ch-seen:*)
Held items:     none
```

### Changed

- `lib/motion.ts`: `chLinearAccelerated(ua?)` reads the engine from the user agent
  (the app's WKWebView by its `CPU iPhone OS` token, Safari by `Version/`, Chrome on
  iOS by the OS). On WebKit before 27.3, which runs `linear()` on the main thread,
  `chSpringCurve` settles on the iOS curve over `2.25 / v` seconds (200 to 520 ms) and
  its `ease` reads that curve, so every caller is fixed without touching it.
  `?chSettle=linear|cubic|auto` A/Bs it on a device. A helper pending iPhone proof,
  not doctrine. `CH_SPRING_SETTLE_MS` stays 462 from the physics.
- `styles/tokens.css`: `--ch-ease-vt-out` is ease-out (F4: desktop Back no longer
  leaves on ease-in, the third curve). New `--ch-dur-pop-back` 312ms and
  `--ch-dur-palette` 100ms (`CH_POP_BACK_MS`, `CH_PALETTE_MS`), zeroed under
  Animations off.
- `lib/changed-value.ts` (new): `useChangedValue` reports a change only after mount;
  with `persistKey` a goal ring fills once per new value since the last view.
- `ui/DigitRoll.tsx` (new): a named hero figure's digit roll, transform only, 280 ms
  on the iOS curve, change-only, final value in the accessible text.
- `styles/motion.css`: `.ch-pulse` (2 to 3 beats, 110 up, 280 down, stops by itself)
  and the `.ch-digitroll` styles.
- `lib/haptics.ts`: `CH_HAPTICS`, the one map from a moment to its feedback; no
  other Clubhouse file reaches the native bridge.
- Doctrine (`.claude/rules/clubhouse.md`, `docs/clubhouse/CHECKLIST_TEMPLATE.md`),
  pinned by `motion-durations-pinned.test.ts`: two curves, the tap-Back pop at
  312 ms, the palette at 100 ms, earned change (digit roll, ring fill, live pulse,
  record chip), the completion tick, the brand entrance and the Team board flight
  as named exceptions, the haptic map, and "Best score" for a window-scoped best.
- `e2e/clubhouse-motion-gate.spec.ts`: an interruption probe reverses the bell and
  the phone modal sheet mid-flight and fails a pop or a teleport
  (`e2e/clubhouse-gate/interrupt.ts`). On the audit's traces the sheet is clean and
  the bell pops 7 to 8 px open as its close starts.
- Desktop checks in the motion gate (`e2e/clubhouse-gate/desk.ts`): the ⌘K palette's
  panel opens within 100 ms and closes in 110 ms with no result row moving, and a
  history Back's page crossfade never runs on an ease-in.

### Why

Owner, 3 Dec 2026: "Apple quality. Smooth and buttery… intentional and alive."
Motion audit `~/helm-audit-runs/2026-12-03-motion-audit/REPORT.md` (S1, F4, B1, B3,
section 8).

### Follow-ups for the other lanes (the doctrine above now states them)

- Lane 2 (shell): tap-Back pop over `CH_POP_BACK_MS` / `--ch-dur-pop-back`;
  `lib/nav-motion.ts` desk-history fallback `'ease-in'` to ease-out; the bell's
  reversal pop the interruption probe reports; brand entrance once per launch, at
  most 1.2 s, off `--ch-ease-io` and the overshoot; no haptic on the offline
  banner; pull to refresh to `press` at its trigger (that changes
  `motion-approved.test.tsx`'s CH-1909 medium-haptic case, a Lane 1 file: assign it).
- Lane 3 (data): HoleMotion only on a real new event; `flyDraftHome` within
  520 ms of the tap; `BestCard` "Best score"; the widgets build on
  `useChangedValue`, `DigitRoll`, `.ch-pulse` and `ch-check-ink`.
- Lane 4 (lists): `Menu` select-per-row, the calendar editor's `warning` that
  should be `error`, `ScoreEntry`'s missing `success`.
- Lane 5 (desktop): the palette over `CH_PALETTE_MS` / `--ch-dur-palette`.
- The e2e motion judge (`e2e/clubhouse-gate/motion.ts`) now knows the named beats
  through `namedBeats(tokens.css)`, each only on its own element: the 312 ms pop on
  the page transition, the 100 ms palette on `.ch-cmd*`, the 390 ms pulse on
  `ch-pulse`. A settle (the iOS curve, 200 to 520 ms) passes anywhere; the gate now
  records each animation's easing so it can tell.
