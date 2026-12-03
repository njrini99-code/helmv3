# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Motion: drill-ins and Home (owner picks MO-7, 11, 12, 13, 15 and 16)

```text
Design package: none (motion options 2026-12-03, motion-2.json; owner picks MO-7 B, MO-11 A, MO-12 A, MO-13 A, MO-15 A, MO-16 A)
PR/commit:      agent/motion-nav
Contract IDs:   11610 (CH-1610), 11616 (CH-1616), wording; 21604 (CH-2603) and 41605 (CH-4605) new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `lib/nav-motion.ts` (MO-7, option B): `chNavPath` gives Stats' `?player=` page an identity of its own
  (`/golf/dashboard/stats?player`), so opening a player from Team stats, Home or Roster pushes and Back pops. The
  player id, window, filter and tab are not part of it. No other route that names a player changes.
- `lib/share-morph.ts` (MO-11, MO-13), additive: `captureShare` falls back to the first `data-ch-share` on show in the
  nearest `data-ch-share-scope` (skipping inert copies); `flyShare` takes an optional `{ z }` so the ghost can stand
  over a pushed screen; `shareFlying(page)` says whether a flight onto that page is under way.
- `shell/PhoneScreen.tsx` (MO-11): an opt-in `share` prop flies the captured figure over the screen's own push (520 ms,
  iOS curve, transform and opacity only). The page beneath is the live page, so its row figure is the one hidden
  (`.ch-pscreen[data-ch-sharing] [data-ch-share]` hides the target in `styles/shell.css`). A finger, the screen leaving,
  or Reduce Motion / Animations off ends or skips the flight.
- `ui/Swap.tsx` (MO-15): under Reduce Motion a swap now crossfades over 180 ms on ease-out in place (`swapVariants`),
  following the written rule (MOTION-AND-VISUAL 3.11: anything that travels becomes a 180 ms fade); it was instant.
  Animations off is still instant. New opt-in `glideAfter` selector also glides the next siblings of the frame's
  enclosing section when the frame's height changes. Every `Swap` caller gets the new Reduce Motion behaviour; the
  catalog rows that said "instant with reduced motion" for a `Swap` now say so (14 rows across 10 catalogs).
- `lib/use-flip-rows.ts`: moved from `screens/roster/` (git mv, unchanged behaviour) so Team stats' Players can use it
  (MO-16).
- `.claude/rules/clubhouse.md` gains one line naming these picks; `CHECKLIST_TEMPLATE.md` widens the shared-figure
  sentence; `motion-durations-pinned.test.ts` pins both.

### Why

- Owner picks on 2026-12-03 from the motion options (motion-2.json). MO-11 and MO-13 widen share-morph and its pinned
  text, approved as one change. Reduce Motion for `ui/Swap`: the owner asked to follow the written rule, a 180 ms fade.

### Verification

- New tests: `lib/__tests__/nav-motion-stats-player.test.ts`, `lib/__tests__/share-morph-scope.test.ts`,
  `shell/__tests__/phone-screen-share.test.tsx`, `ui/__tests__/Swap-reduced-glide.test.tsx`; the pinned motion test.
- Not checked on a device (code-only session: no browser, no Simulator). See the PR for the list.
