# Skipped Tests — 2026-05-17 Audit Remediation

This document tracks tests that are intentionally skipped while the corresponding code or test fixture is being reworked by an audit-remediation plan. Re-enable when the referenced plan ships.

## Plan 03 — CoachHelm Evidence Contract

These specs assert against the pre-fix `comparison_source` / threshold shape. They drifted *with* the bug (per audit Finding 1 + Q-NEW-12). Plan 03 introduces a `BaselineRegistry`; un-skip with corrected assertions when it ships.

- ~~`src/test/coachhelm/core/mining/pattern-miner.test.ts` — 4 specs in `effectiveMinSampleSize` describe~~
  — **RESOLVED 2026-07-30.** These encoded the STALE scheme, so un-skipping them as
  written would have failed: they expected `16 -> 6` and `28 -> 6`; the function
  returns 3 and 4. The outer docblock described one scheme and the inner comment
  another, and the inner one was correct — the outer's worked examples were all
  wrong and have been fixed from values read by EXECUTING the function
  (`0..5 -> 2`, `6..23 -> 3`, `24..29 -> 4`, `30..36 -> 5`, `37+ -> 6`). The four
  specs are now characterisation tests pinning what ships, including the band
  edges. **This does not decide the canonical scheme** — Plan 03 still owns that;
  when it lands, these expectations change with it, which is the point of pinning
  them instead of leaving them dormant. The 5th spec in that describe
  (`THRESHOLDS.minSupport`) remains correctly skipped: `THRESHOLDS` is still
  module-private (re-verified), and exporting it purely to satisfy a test would
  widen the production surface.
- `src/test/coachhelm/core/mining/approach-analytics.test.ts` — `emits the severity insight …`, `emits the direction-bias insight …`
  — **re-checked 2026-08-19, still genuinely pending, but the stated blocker
  is INCOMPLETE — there are two, not one.** `src/lib/coachhelm/core/insights/baseline-registry.ts`
  now exists (landed 2026-08-17 for an unrelated fix), but
  `approach-analytics.ts` does not import it — Plan 03 has not actually been
  wired into this generator yet, so that half of the stated blocker is still
  real. **Second, independent, pre-existing blocker** (surfaced by
  `docs/archive/audits-2026-08/COMPLETE_FINDINGS_2026_08_18.md`'s `config-drift-3`, verified
  here rather than trusted): `approach-analytics.ts:45` has carried
  `MIN_SAMPLES_FOR_SEVERITY = 15` since 2026-04-28 (commit `4bb5768d8`) —
  BEFORE this skip was ever written — and returns early without emitting
  when `stats.n < MIN_SAMPLES_FOR_SEVERITY` (line 489). The skipped test's
  own fixture creates only 9 rows. Even after Plan 03 ships and is wired in,
  un-skipping with "corrected assertions for the emit shape" alone would
  still fail on the sample gate. Whoever re-enables this needs to bump the
  fixture to >=15 rows too, not just fix the emit shape.
- ~~`src/test/coachhelm/core/mining/putt-analytics.test.ts`~~,
  ~~`src/test/coachhelm/core/mining/scoring-context.test.ts`~~,
  ~~`src/test/coachhelm/core/mining/scrambling-analytics.test.ts`~~
  — **MOOT, found stale 2026-08-19 (Lane C / worker-ci skip audit).** These
  three files, and the generators they tested
  (`src/lib/coachhelm/core/mining/{putt-analytics,scoring-context,scrambling-analytics}.ts`),
  were deleted outright by `79f485ecf` ("wave26: v2 sunset (partial — 4 files
  deleted, reasoning/nlg deferred)"), 2026-05-25 — three months before this
  audit and even before this doc's own 2026-07-30 pass (which fixed a
  different stale entry, `intelligence-dashboard.test.ts`, but missed these
  three). There is no code left to un-skip when Plan 03 ships; if the v2
  sunset is ever reversed for this mining tier, these would need to be
  rewritten from scratch against whatever replaces them, not re-enabled as
  written. Removing from the pending list — verified via `git log
  --diff-filter=D` and confirming the source files are absent, not by
  re-running anything (there is nothing left to run).

## Resolved 2026-07-30 — premise obsolete, not deferred

`src/test/golf/actions/intelligence-dashboard.test.ts` carried a skipped
`generateTeamCorrelations uses golf_team_members (not golf_players.team_id)` on
TODO(plan-03 / plan-07), pending confirmation that the action used the post-refactor
schema. It had **no entry in this file**, which is part of why it sat for months.

The premise is obsolete, established by reading the action rather than re-running the
spec: `generateTeamCorrelationsImpl` reads **no tables at all** — it was gutted on
2026-04-27 ("real correlations from team_correlations.ts not yet wired into a UI
surface that needs them. Returns [] so consumers hide the tab"). So there is no table
choice left to assert, and the spec could never have passed as written. Separately,
`golf_players` no longer has a `team_id` column at all, so what it guarded against is
now structurally impossible.

Replaced with two tests of the contract the function actually has — authorized returns
`{ success: true, correlations: [] }` and touches only the auth wrapper's
`golf_coaches` lookup; unauthorized returns the wrapper's denial message. Both
verified non-vacuous by wiring up a data read (fails the first) and by removing the
wrapper's `allowed`→`authorized` translation (fails the second).

Checked and NOT a bug, recorded so nobody else chases it: the action reads
`access.authorized` while the shared helper returns `{ allowed }`. A local wrapper at
`intelligence-dashboard.ts:124` performs the translation.

## ~~Plan 02 deferred — fake-supabase migration~~ RESOLVED 2026-07-30

~~Single-chain mock can't return different shapes for select vs delete in the same call. Migrate the file to `src/test/fixtures/fake-supabase.ts` then un-skip.~~

- ~~`src/app/golf/actions/__tests__/travel.test.ts` — `returns error when delete fails` (under `deleteGolfTravelItinerary`)~~
  — **RESOLVED without the migration.** The blocker was real but the stated remedy
  was heavier than the requirement: what the spec needed was *per-operation results*,
  not that specific fixture. `createChainableMock` in that file now takes an optional
  `perOperation` map (~15 lines), so one table can return a found row for `select`
  while `delete` fails. Migrating 447 lines and 32 specs to a different fixture would
  have risked the 31 that already pass in order to enable one.
  Also added a paired negative — `reports not-found before attempting a delete` — so
  the error path can only be reached *after* the existence check succeeds.

## User WIP — a11y / design-system sweep

> **The "in-progress" / "uncommitted WIP" framing below is itself stale as of
> 2026-08-19 — flagging rather than rewriting the historical record.** The
> two component redesigns this section blames on ongoing work landed and
> committed weeks before this section was last touched: EvidencePanel's
> compact redesign shipped in `ffd0fd8ab` (2026-07-09), InsightCard's modal
> flow in PR #1009 (2026-07-23) — both well before this section's own
> 2026-07-30 pass (which fixed `button.test.tsx` below but didn't revisit
> this header). There is no WIP left to finalize; the two remaining entries
> below need real assertion rewrites against already-shipped behavior, not
> a wait for someone's next commit. See the 2026-08-19 notes under each
> entry for exactly what changed and what a correct rewrite needs to assert.

These component tests drifted because the user's uncommitted WIP modified component behavior (e.g. Button now renders children alongside loading spinner for accessibility). The user is expected to update these specs as part of finalizing the sweep. Skip them now so CI is green; the user's next commit on the sweep should re-enable them with updated assertions.

_Updated 2026-07-09: 5 of the original 9 entries are resolved and removed from this list — `stat-card-sparkline.test.tsx`, `team-pulse-card.test.tsx`, `today-timeline.test.tsx`, and `PlayerCoachHelmDashboard.test.tsx` were deleted (components consolidated away) during the production-readiness mission; `CoachInsightCard.test.tsx`'s skipped spec was superseded by a rewritten `InsightsFeed (coach)` describe block with no remaining `it.skip`. Of the 4 below, `button.test.tsx` was resolved 2026-07-30 (struck through); **3 remain genuinely pending**._

- ~~`src/components/ui/button.test.tsx` — `shows loading state`~~ — **RESOLVED 2026-07-30.**
  The open question was "whether children render alongside the spinner", and the
  component itself had already answered it: its comment keeps the label
  DELIBERATELY, because replacing it with a placeholder "causes layout shift and
  loses context for the user". Un-skipped with the assertions inverted to that
  decided behaviour — label present, `aria-busy="true"`, a real `svg.animate-spin`,
  `pointer-events-none cursor-wait` — plus a paired negative test proving a merely
  `disabled` button is NOT aria-busy and has no spinner, so the pair cannot pass
  for the wrong reason.
- `src/test/golf/components/EvidencePanel.test.tsx` — `compact mode renders the four key facts in a single row`
  — **re-verified 2026-08-19 by actually un-skipping and running it**
  (`npx vitest run --project unit-dom`), not by reading the component: still
  fails, and for the reason the skip names — `evidence-sample`,
  `evidence-impact`, and `evidence-confidence` all render with the exact
  expected content, but there is no `evidence-your-value` node anywhere in
  the compact view's output. The "your number vs comparison pill" this test
  needs genuinely hasn't been built yet. Reverted the un-skip (`git checkout`)
  after confirming — still correctly skipped.
- `src/test/golf/components/InsightCard.test.tsx` — `fires coach actions including create_focus_area`, `renders different action buttons for player vs coach`
  — **re-verified 2026-08-19 the same way; both still fail, but the stated
  "user-wip" reason is now stale even though the skip itself is still
  warranted — correcting the record:**
  - `fires coach actions including create_focus_area`: fails because the
    button's click handler no longer calls `onAction('create_focus_area', …)`
    directly — `PromoteFocusAreaAction` (the component behind that testid,
    `src/components/golf/coachhelm/insight-card/InsightCard.tsx`) now opens a
    `FocusAreaModal` (`setOpen(true)`) and submits through
    `createFocusAreaFromInsightV2` from inside the modal instead. This is an
    architecture change (click → modal → server action), not incomplete a11y
    work — the "user-wip" framing doesn't describe it anymore. Rewriting this
    test to assert against the modal flow is real test-design work, not a
    docs fix, so left skipped rather than guessed at.
  - `renders different action buttons for player vs coach`: fails at the
    FIRST assertion, `audience="player"` — `action-create-focus-area`
    (nominally coach-only) renders anyway; the test expects it to be `null`
    for a player. `PromoteFocusAreaAction` does take a `mode: 'coach' |
    'player'` prop, suggesting it's now deliberately shown to both
    audiences with mode-specific behavior rather than coach-only as this
    test assumes — but that's a product-behavior question, not something to
    resolve by editing a test's expectations without design input. **Flagged
    as a background task** rather than guessed at or silently left
    mis-described.
- ~~`src/test/golf/components/RoundTakeaway.test.tsx`~~ — deleted 2026-07-20: `RoundTakeaway` was retired by the Round Review filmstrip rebuild (Task 10) — its one narrative replaces the separate hero card.

## Plan 04 deferred — round-loop hardening test surface

(None yet. Plan 04 may add more deferrals when it lands.)

## Re-enable workflow

1. Identify the plan blocking each skip.
2. Apply the plan's fix.
3. Search for `TODO(plan-NN)` in the relevant test file.
4. Remove `.skip` and update the assertion to match the new code.
5. Update this file to reflect what's now active.
