import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { scanActionFile } from './coverage-scanner';
import { assertAreaFullyWrapped, GOLF_SPLIT_ACTION_FILES } from './coverage-contract.shared';

describe('coverage-scanner', () => {
  it('parses the golf action files and finds savePartialRound wrapped with feature round_tracking', () => {
    const scan = (file: string) => scanActionFile(join(process.cwd(), `src/app/golf/actions/${file}`));
    const partial = scan('round-partial.ts');
    const team = scan('team-management.ts');
    const courses = scan('saved-courses.ts');
    expect(partial.exports).toContain('savePartialRound');
    expect(team.exports).toContain('invitePlayerToTeam');
    expect(partial.wrapped.get('savePartialRound')).toEqual({ feature: 'round_tracking' });
    // invitePlayerToTeam is now wrapped (roster_management, W15 Batch 5) —
    // proves the scanner distinguishes wrapped from unwrapped exports within
    // the same file. golf.ts's LAST 4 exports (getPlayerSavedCourses et al.)
    // landed in Batch 6, so as of B6 the whole file is fully wrapped.
    expect(team.wrapped.get('invitePlayerToTeam')).toEqual({ feature: 'roster_management' });
    expect(courses.wrapped.get('getPlayerSavedCourses')).toEqual({ feature: 'course_library' });
  });

  it('exports list matches a fresh regex scan (sanity: scanner is not hard-coded)', () => {
    // alerts.ts served as this scanner's stable fully-unwrapped fixture
    // through W15 Batch 6, then got wrapped itself in Batch 7 (alerts_system)
    // — by Task 16a every real golf action file is fully wrapped, so this
    // sanity check now uses a synthetic fixture that can never legitimately
    // get wrapped (see fixtures/unwrapped-actions.fixture.ts for the handoff
    // history: round-drafts.ts → course-library.ts → alerts.ts → fixture).
    const scanned = scanActionFile(
      join(process.cwd(), 'src/lib/admin/__tests__/fixtures/unwrapped-actions.fixture.ts'),
    );
    expect(scanned.exports.sort()).toEqual(
      ['unwrappedFixtureFnOne', 'unwrappedFixtureFnTwo'].sort(),
    );
    expect(scanned.wrapped.size).toBe(0);
  });

  it('flags a wrap whose export never calls the observed const (audit N4 — dead wrapper)', () => {
    // See fixtures/broken-delegation.fixture.ts: `withAdminObserved` textually
    // co-occurs with the export name (the pre-hardening scanner's only
    // check), but the export body calls the Impl directly instead of the
    // observed const, so the registration is dead code that would silently
    // never log. `wrapped` still records the (name, feature) pair — the new
    // `undelegatedWraps` set is what surfaces the gap.
    const scanned = scanActionFile(
      join(process.cwd(), 'src/lib/admin/__tests__/fixtures/broken-delegation.fixture.ts'),
    );
    expect(scanned.exports).toEqual(['brokenDelegationFn']);
    expect(scanned.wrapped.get('brokenDelegationFn')).toEqual({ feature: 'admin_dashboard' });
    expect(scanned.undelegatedWraps.has('brokenDelegationFn')).toBe(true);
  });
});

describe('assertAreaFullyWrapped — self-test (proves the harness detects gaps)', () => {
  it('does NOT throw for the golf.ts split files — fully wrapped as of Batch 6', () => {
    // Batch 1 (round_tracking/qualifiers/my_qualifiers, 13 exports incl. the
    // pre-existing savePartialRound exemplar) + Batch 2 (calendar_events/
    // notifications, 18 exports) + Batch 4 (createAnnouncement) + Batch 5
    // (roster_management: invitePlayerToTeam, updatePlayerStatus,
    // getPendingInvitations) + Batch 6 (course_library: getPlayerSavedCourses,
    // savePlayerCourse, touchSavedCourse, getRecentCoursesForPlayer) cover all
    // 39 golf.ts exports — no exclusions needed anymore.
    expect(() =>
      assertAreaFullyWrapped(GOLF_SPLIT_ACTION_FILES),
    ).not.toThrow();
  });

  it('THROWS listing every unwrapped export in the synthetic fixture (W15 Task 16a)', () => {
    // See fixtures/unwrapped-actions.fixture.ts — a permanently-unwrapped
    // stand-in now that every real golf action file (alerts.ts included,
    // as of Batch 7) is fully wrapped.
    let thrown: Error | null = null;
    try {
      assertAreaFullyWrapped(['src/lib/admin/__tests__/fixtures/unwrapped-actions.fixture.ts']);
    } catch (err) {
      thrown = err instanceof Error ? err : new Error(String(err));
    }
    expect(thrown).not.toBeNull();
    const message = thrown?.message ?? '';
    expect(message).toContain('unwrappedFixtureFnOne');
    expect(message).toContain('unwrappedFixtureFnTwo');
    expect(message).toContain('2 coverage gap(s)');
  });

  it('throws when an export is not wrapped', () => {
    // The synthetic fixture is entirely unwrapped by design — asserting it
    // proves the harness surfaces a gap rather than a false pass.
    expect(() =>
      assertAreaFullyWrapped(['src/lib/admin/__tests__/fixtures/unwrapped-actions.fixture.ts']),
    ).toThrow(/NOT wrapped with withAdminObserved/);
  });

  it('THROWS for a wrap whose export never calls the observed const (audit N4)', () => {
    // See fixtures/broken-delegation.fixture.ts — proves the delegation
    // check is wired into the actual gap-reporting path, not just exposed
    // as an unused field on ScannedFile.
    expect(() =>
      assertAreaFullyWrapped(['src/lib/admin/__tests__/fixtures/broken-delegation.fixture.ts']),
    ).toThrow(/dead wrapper/);
  });
});

// Flipped ON in W15 Task 16a: every non-CRM 'use server' action file under
// src/app/golf/actions/** (minus the spec §1.3 exclusion manifest) + the 10
// golf exports of src/app/actions/messages.ts + src/app/admin/actions/
// triage.ts is fully wrapped with a valid FeatureKey. This is a permanent
// invariant, not a one-time batch check — the file list below is DISCOVERED
// by walking the directory tree (not hard-coded), so a future PR that adds a
// new action file to src/app/golf/actions/** without wrapping it fails this
// test automatically, with no manual list maintenance required.

// spec §1.3 "Also not wrapped" manifest — files that are NOT action
// boundaries (helpers/types/re-export shims) and are therefore excluded from
// the coverage math by design, not by omission.
const NOT_ACTION_BOUNDARY_FILES = new Set<string>([
  'src/app/golf/actions/messages.ts', // re-export shim, no 'use server' logic
  'src/app/golf/actions/insight-delivery-ranking.ts',
  'src/app/golf/actions/team-category-insights-helpers.ts',
  'src/app/golf/actions/player-fingerprint-types.ts',
  'src/app/golf/actions/stats-data-types.ts',
  'src/app/golf/actions/stats-leak-maps-types.ts',
  'src/app/golf/actions/recruit-documents-categories.ts',
  'src/app/golf/actions/team-switcher.constants.ts',
  'src/app/golf/actions/admin/rollup-a.ts',
  'src/app/golf/actions/admin/rollup-b.ts',
  'src/app/golf/actions/admin/rollup-c.shared.ts',
]);

// spec §1.3 CRM exclusion — owner directive: never touch CRM. Filename
// exclusion `crm-*.ts` PLUS the one CRM-adjacent file that misses the
// filename rule.
const CRM_PREFIX_RE = /^crm-/;
const CRM_ADJACENT_FILES = new Set<string>(['src/app/golf/actions/resend-activity.ts']);

/**
 * Discover every non-CRM, non-excluded `'use server'` action file under
 * `src/app/golf/actions/**` (recursing, skipping `__tests__`). A file only
 * needs to be added to `NOT_ACTION_BOUNDARY_FILES` above if it is a helper/
 * types/shim file that happens to live in this directory — genuine new
 * action files are picked up automatically and must be wrapped or this
 * test fails.
 *
 * Uses `readdirSync(dir, { withFileTypes: true })` so directory-vs-file is
 * read directly off the same listing (no separate `statSync` check-then-act
 * on the path — CodeQL js/file-system-race), and tolerates a file vanishing
 * between the listing and the read (ENOENT) instead of crashing the test on
 * a benign TOCTOU race with a concurrent build/editor write.
 */
function discoverGolfActionFiles(): string[] {
  const root = process.cwd();
  const actionsDir = join(root, 'src/app/golf/actions');
  const found: string[] = [];

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '__tests__') continue;
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) continue;

      const rel = relative(root, abs).split('\\').join('/');
      if (CRM_PREFIX_RE.test(entry.name)) continue;
      if (CRM_ADJACENT_FILES.has(rel)) continue;
      if (NOT_ACTION_BOUNDARY_FILES.has(rel)) continue;

      let source: string;
      try {
        source = readFileSync(abs, 'utf8');
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw err;
      }
      if (!source.includes("'use server'") && !source.includes('"use server"')) continue;

      found.push(rel);
    }
  };

  walk(actionsDir);
  return found.sort();
}

// The 10 golf-named exports of src/app/actions/messages.ts (spec §2.1) — the
// generic sport-branching exports (sendMessage, createConversation, etc.)
// and every `*Baseball*` export in that file stay UNTOUCHED (baseball hold)
// and must be excluded here so this test does not demand they be wrapped.
const MESSAGES_TS_NON_GOLF_EXPORTS = [
  'sendMessage',
  'createConversation',
  'markMessagesAsRead',
  'sendBaseballMessage',
  'createBaseballConversation',
  'markBaseballMessagesAsRead',
  'updateMessage',
  'deleteMessage',
  'updateBaseballMessage',
  'deleteBaseballMessage',
];

describe('global tripwire', () => {
  it('every non-CRM golf action export is wrapped with a valid FeatureKey (W15 Task 16)', () => {
    const golfActionFiles = discoverGolfActionFiles();

    // Sanity floor: fails loudly if directory discovery breaks (e.g. someone
    // reorganizes src/app/golf/actions/** so the walk finds nothing) rather
    // than silently passing an empty-file no-op.
    expect(golfActionFiles.length).toBeGreaterThanOrEqual(76);

    expect(() =>
      assertAreaFullyWrapped([
        ...golfActionFiles,
        'src/app/admin/actions/triage.ts',
      ]),
    ).not.toThrow();

    expect(() =>
      assertAreaFullyWrapped(['src/app/actions/messages.ts'], {
        exclude: { 'src/app/actions/messages.ts': MESSAGES_TS_NON_GOLF_EXPORTS },
      }),
    ).not.toThrow();
  });

  // A FLOOR, not an exact count (2026-09-23). The invariant that matters —
  // every discovered export is wrapped with a valid FeatureKey — is the test
  // above, and it is exhaustive. This one guards against DISCOVERY silently
  // shrinking (a reorganized directory, a lost 'use server'), which a floor
  // catches. As an exact number it collided whenever two open PRs each added
  // an action ("expected 430 to be 429"): each PR bumped it for itself, and
  // the second to merge went red on main's count. Adding actions never needs
  // an edit here; removing enough of them to cross the floor is a deliberate
  // change that should lower it with a note.
  it('total wrapped-and-valid action count across the discovered area stays above its floor', () => {
    const golfActionFiles = discoverGolfActionFiles();
    let total = 0;

    for (const relFile of [...golfActionFiles, 'src/app/admin/actions/triage.ts']) {
      const scanned = scanActionFile(join(process.cwd(), relFile));
      total += scanned.exports.length;
    }

    const messagesScanned = scanActionFile(join(process.cwd(), 'src/app/actions/messages.ts'));
    const golfMessageExports = messagesScanned.exports.filter(
      (name) => !MESSAGES_TS_NON_GOLF_EXPORTS.includes(name),
    );
    total += golfMessageExports.length;

    expect(golfMessageExports.length).toBe(14);
    // 425 as of W2 (2026-07-09): +getPlayerHubSummaryData (player-hub-data.ts,
    // withAdminObserved-wrapped) — the Hub→Dashboard merge's extracted read.
    //
    // 419 as of the 2026-07-09 security fix (-6 from 425): this tripwire
    // live-scans every DISCOVERED file's real `export async function` list
    // (via scanActionFile), so it catches a superset of what
    // feature-registry.test.ts's manifest-length count does (-5 there — see
    // that file's comment). The same four functions are involved, but here
    // the drop is -6 because two whole files drop out of discovery, not just
    // two exports:
    //   - `getDetailedStatsAsAdmin` (stats-data.ts) is no longer exported —
    //     the file keeps its 'use server' directive and its other exports,
    //     so this is a straight -1 export.
    //   - `triggerPlayerInsightsAfterRound` (insights.ts) is no longer
    //     exported for the same reason — another straight -1 export. (Its
    //     name remains, unexported, in FEATURE_REGISTRY's explicit array for
    //     that file, which is why feature-registry.test.ts's count doesn't
    //     move for this one.)
    //   - `evaluateAndPersistGoals` + `runGoalProgressForPlayers`
    //     (v3/goal-progress.ts) and `runFocusAreaProgressForPlayers` +
    //     `evaluateAndPersistFocusAreas` (v3/focus-area-progress.ts) moved to
    //     src/lib/golf/progress-drivers.ts, a plain module with NO
    //     'use server' directive. Both source files lost their 'use server'
    //     directive entirely (now just `export {}`), so
    //     discoverGolfActionFiles() no longer picks them up at all —
    //     -2 exports per file, -4 total.
    // All four were caller-supplied-player_id admin-bypass functions with
    // zero auth in a 'use server' file — Next.js makes every such export a
    // public, directly-POSTable action regardless of who actually imports it.
    // 425 - 1 - 1 - 4 = 419.
    //
    // 2026-07-10 feature-flow sweep added qualifier editing. The old
    // `reconcileQualifierStatus` page-view mutation was removed on
    // 2026-08-22: only coaches may close a qualifier explicitly.
    //
    // 422 as of the 2026-07-17 course-library-owner-gate fix (#913, +1):
    // course-library.ts (already 'ALL'-mapped to `course_library`) gains
    // `getCourseTeeHoles` — a new withAdminObserved-wrapped read that powers
    // the course detail sheet's read-only "Holes" summary. No manifest edit
    // was needed (the file is a whole-file 'ALL' owner), so this live scan
    // and feature-registry.test.ts's manifest-length count both move by
    // exactly +1.
    //
    // 425 as of the 2026-07-19 Triage Desk server layer (+3): NEW file
    // `signal-groups.ts` (discovered live by `discoverGolfActionFiles()`,
    // since it's under src/app/golf/actions/** with a 'use server'
    // directive) adds 3 withAdminObserved-wrapped exports — `getSignalGroups`,
    // `reviewSignal`, `dismissSignal` — all feature `intelligence_dashboard`
    // (the Triage Desk lives on the canonical Intelligence route).
    // 426 as of the completed Triage Desk wiring (+1):
    // refreshTeamAnalysisAsCoach is the authenticated, rate-limited manual
    // team scan. signal-groups.ts is now also represented in the canonical
    // feature manifest instead of relying on this live-tree tripwire alone.
    // 427 as of the player Stats bundle (+1):
    // getPlayerStatsDashboardBundle consolidates the Stats surface reads into
    // one bounded, withAdminObserved-wrapped server action.
    // 431 as of the unified notifications feed (+4): getUnifiedNotifications,
    // getNotificationsUnreadCount, markNotificationRead, markAllNotificationsRead
    // in src/app/golf/actions/unified-notifications.ts — the notifications
    // wave's bounded, withAdminObserved-wrapped server actions.
    // 432 as of the class-schedule screenshot import (+1):
    // extractClassesFromScheduleImage in src/app/golf/actions/schedule-image.ts
    // — the vision-extraction action, withAdminObserved-wrapped.
    // 433 as of security fixes: added logServerError wrapper in crm-gmail-send.ts.
    // 433 also covers recurring tasks (#1238): createRecurringTask in
    // src/app/golf/actions/tasks.ts — the series-create action, bounded by
    // MAX_SERIES_OCCURRENCES and withAdminObserved-wrapped like its siblings.
    // creating a second organization for a school that already exists.
    // 436-439: the pending-assistant path. A head coach hands out ONE code;
    //   whoever types it picks Player or Assistant coach, and the assistant
    //   choice records a REQUEST (createPendingAssistantCoach) that a head
    //   coach approves (list/approve/decline). The approval is the grant —
    //   writing golf_team_coach_staff is the whole of team access — so the
    //   single-code flow ships without re-opening 266d02d91's escalation.
    // 435: createStaffInvite + redeemStaffInvite — coach-issued staff
    // invitations, replacing a join-code path that let any player
    // grant themselves program-administrator.
    // 436 as of the stats round-scope picker (+1): getPlayerRoundOptions in
    // src/app/golf/actions/stats-data.ts — lists a player's completed rounds
    // so the ~75-stat panel can be scoped to one. withAdminObserved-wrapped
    // and access-gated by verifyPlayerAccess like its siblings in that file.
    // 437: previewStaffInvite (teams.ts) — preview a staff invitation before
    // redeeming it (staff join flow).
    // 438: signupWithStaffInviteAction (auth.ts) — create account for staff
    // invited to join a program.
    // 443: getGolfCoachEntry (golf/actions/coach-entry.ts) — where a signed-in
    //   coach account belongs. Wrapped because it is a ROUTING decision: a
    //   silent failure sends somebody to the wrong onboarding rather than
    //   showing them an error.
    // 444: updateRoundType (golf/actions/round-type.ts) — change a submitted
    //   round's type, and keep its qualifier linkage honest. demoSafe because
    //   it moves a score in or out of a qualifier's standings.
    // 445: listTeamCoachingStaff (teams.ts) — the coaching staff of a team,
    //   head coach first. Added when assistants started joining at signup and
    //   were visible nowhere on the Team page.
    // 446: getAdminStuckRounds (admin-data.ts) — status='in_progress' +
    //   updated_at-correct stuck-rounds query for the admin overview "Rounds"
    //   card, replacing a filter that couldn't distinguish a completed round
    //   with no score from a genuinely stuck one. admin-data.ts is already
    //   'ALL'-mapped to admin_dashboard, so this live scan picks it up with
    //   no manifest edit needed.
    // 447 as of #1485 (+1): getPlayerTrajectory (insights.ts) — TrajectoryForecaster's
    //   first consumer, a coach-only read that calls the forecaster directly
    //   (not the full analyzePlayer orchestrator). withAdminObserved-wrapped.
    //   insights.ts is one of the six explicit (non-'ALL') multi-feature
    //   files in FEATURE_REGISTRY, so it needed a manifest edit too — added
    //   to coachhelm_ai_engine's array alongside its siblings analyzePlayer/
    //   generateTournamentPrep/getPlayerPatterns (see feature-registry.ts).
    // 2026-08-22: -1 removes reconcileQualifierStatus. Qualifier closure is
    // a coach-only explicit action, not a page-view side effect.
    // 2026-09-02 (+1): updateAnnouncement (announcements.ts) — a coach edits a
    //   posted announcement's title/body/urgency/acknowledgement in place
    //   instead of delete-and-recreate (GAPS_AUDIT_INTERACTION_CRUD). Wrapped
    //   like deleteAnnouncement; announcements.ts is 'ALL'-mapped, so this
    //   scan picks it up with no manifest edit.
    // 2026-09-05 (-19), resolving the duplicate-exports ratchet: deleted
    // courses.ts (-5: getSavedCourses/getCourseWithHoles/createCourse/
    // updateCourse/deleteCourse — a self-declared "DEPRECATED — DO NOT WIRE,
    // ZERO importers" file, also independently named in
    // docs/archive/audits-2026-08/DEAD_CODE_DEAD_DB_2026-08-20.md §B2/§B3) and
    // task-templates.ts (-13 — same §B2 zero-importer list; crm-templates.ts
    // is the live template-CRUD surface), and dropped round-reviews.ts's
    // dead `createFocusAreaFromReview(reviewId, focusAreaData)` (-1 — zero
    // importers; development.ts's camelCase-args variant is the one every
    // real caller uses). See src/lib/admin/__tests__/feature-registry.test.ts
    // for the matching 439 -> 420 manifest-size update.
    // 2026-09-07 (+4), golf group membership: getGolfGroupAddCandidates,
    // addGolfGroupMember, removeGolfGroupMember and leaveGolfGroup in
    // src/app/actions/messages.ts — the group-details sheet's membership
    // writes plus the read that populates its add list. All four are
    // withAdminObserved-wrapped with feature `messaging`, so the golf-message
    // export count moves 10 -> 14 and the total 428 -> 432. Three of them are
    // gated by RLS that ships unapplied in the same PR
    // (20260907160000_golf_team_chat_membership_management.sql); the wrapper
    // requirement is about the action being a public POSTable surface, which
    // it is either way.
    // 2026-09-09 (+4), calendar premium: updateAttendanceNote (coach note on
    // an attendance row) plus three reads — getScheduleWindow (find-a-time
    // workspace), getConflictInbox (conflict centre) and
    // getClassOccurrenceDetail (class detail behind golf_player_classes RLS)
    // — in src/app/golf/actions/{attendance,scheduling,conflict-inbox,
    // class-detail}.ts, all wrapped with feature `calendar_events`. The three
    // reads carry no demoSafe. Total 432 -> 436.
    // 2026-09-22 (-5), dead-code cleanup: removed acknowledgeComposedInsight
    // and dismissComposedInsight (insights.ts, zero live callers) and
    // bulkDismissInsights/bulkAcknowledgeInsights/bulkResolveInsights
    // (insight-management.ts, zero live callers). Total 436 -> 431.
    // 2026-09-22 (-2), fix #6: removed generateTeamInsight and
    // generateTournamentPrep from insights.ts. generateTeamInsight's last
    // caller (IntelligenceCommandCenter.tsx) was deleted 2026-07-23 (#1009)
    // and never replaced; generateTournamentPrep (#1485) never had a UI
    // caller. Both confirmed via `git log -G` for the last removed .tsx
    // call site. Total 431 -> 429.
    // 2026-09-23 (+3), addendum A8 slice 2: logFocusAreaPracticeSession,
    // addFocusAreaCriterion and setFocusAreaCriterionMet in the new
    // src/app/golf/actions/focus-area-practice-log.ts, all withAdminObserved-
    // wrapped with feature `development_plans_coach`. Both surfaces they
    // touch shipped behind coachhelm_focus_area_practice_log (a flag since
    // removed) and its own migration. Total 429 -> 432.
    // 2026-09-23 (+2), A9 slice 3 (repair-plan §14.12): getInsightAttributionReadout
    // and getPlayerAttributionReadouts in the new
    // src/app/golf/actions/insight-attribution.ts — the coach-facing read of
    // comparable-opportunity attribution results, both withAdminObserved-wrapped
    // with feature `coachhelm_analytics` (same feature as the sibling
    // getInsightEffectiveness/getPlayerEffectiveness reads). Total 432 -> 434.
    // 2026-09-23 (+1), A4 slice 3b (repair-plan §13, work package A4):
    // getRoundReviewSequenceAttribution in the new
    // src/app/golf/actions/round-review-sequence-attribution.ts — a
    // read-only, decorative Round Review mount, flag-gated
    // (coachhelm_a4_sequence_attribution_surface, default off) with the
    // flag check first so a flag-off call makes zero DB calls.
    // withAdminObserved-wrapped with feature `round_review_ai` (mirrors
    // getPlayerStandingForReview's 'player_or_coach' pattern on the same
    // page). This wrapping was added in the train-2 merge — the action
    // shipped unwrapped in the PR. Total 434 -> 435.
    // 2026-09-23 (+1), PR #2046 (merged into train 2 independently of the
    // above): getRoundReviewNarrative (round-review-narrative.ts), the
    // round-review narrative action — withAdminObserved-wrapped with
    // feature `round_review_ai`, gated behind
    // `coachhelm_round_review_narrative` (default off). Total 435 -> 436.
    // 2026-09-23: exact count (436) replaced by a floor — see the note on
    // this test. The history above stays as the record of what moved it.
    expect(total).toBeGreaterThanOrEqual(425);
  });
});
