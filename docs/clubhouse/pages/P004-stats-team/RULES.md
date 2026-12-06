# P004 — Stats: business rules (S1–S10)

From the Stats audit of 2026-12-02 (`~/helm-audit-runs/2026-12-02-stats-audit/REPORT.md`).
Each rule says where it lives and whether it holds today. The feature doc
(`memory/features/stats-analytics.md`, "Stats audit 2026-12-02") has the detail.

| Rule | What it says | Where | State |
|---|---|---|---|
| S1 Which rounds count | Completed, not test, with a total; practice off by default. Unchanged. | `season.ts` (`loadSeasonRounds`, `countsForScoring`) | Holds |
| S2 One estimate policy | Strokes gained estimated from a scorecard is left out on every screen or on none. Left out (`sgPolicy.estimated = 'exclude'`). **Owner approved, 2 Dec 2026.** | `stats-sg-mix.ts`; loaders via `loadSgRounds` / `applySgPolicy` (`stats-common.ts`): Stats, Coach Home, Player Home, Roster, CoachHelm figures | Holds; decision open |
| S3 Coverage | A round is shot-tracked only with a usable shot on 14 of 18 holes (7 of 9). A partial round keeps its score; its strokes gained does not count toward SG averages or the three-round minimum. A round card whose strokes gained was left out this way shows a "Tracked N of 18" (or "of 9") chip beside its SG on Coach Home and Player Home (owner decision, 2 Dec 2026). | `loadMeasuredRounds`, `coverageFloor`, `sgAsCounted` → `sgTracked` | Holds |
| S4 Par-3 tee shot | A par-3 tee shot is Approach, in the TypeScript engine and the SQL functions. | `getStrokesGainedCategory`; held migrations `20261202120000` + recompute `20261202120100` | TS holds; SQL held (owner decides) |
| S5 Visibility | A player sees their own rounds; teammates see scores and rank only; a coach sees an active or inactive member's rounds. | RLS; `detailedStatsScope` (`stats-data.ts`) | Partly: teammate narrowing not done (plan in the PR). `getDetailedStats` gives a coach only rounds on teams they staff (P2-5), narrower than S5's "whatever the round's team": open question |
| S6 Inactive players | Keep their own stats page; coaches see their full figures; out of team averages. | `routes/stats.tsx` + `resolveOwnStatsTeam`; migration `20261202120200` (applied 2026-12-03; an inactive player's figures only for rounds the coach can already read); team loaders read active members | Holds |
| S7 Players who left | Drop out of team stats, and the page says so. | team loaders (active members) | Drop out: holds. "Says so": not done |
| S8 Last N | Shows the oldest date it includes. | — | Not done in this change |
| S9 Export | Describes itself: window dates, rounds, rounds with SG, scoring average, baseline, estimate rule. Works in the iOS app; the toast only once the file is out. | `screens/stats/team-export.ts`, `ExportButton` | Holds |
| S10 Failed reads | A failed read stays flagged; for strokes gained "SG basis unknown". | `sgMixOf` → `SG_BASIS_UNKNOWN`; loaders' `sgBasisUnknown` | Holds; an "SG basis unknown" chip sits beside the SG figure on Coach Home (leaderboard SG column), Roster (each card's SG; once after the table's page caption; caption words in the panel, phone rows and phone profile) and Player Home (Strokes gained), owner decision 2 Dec 2026 |

Constants worth knowing: `POOLED_SD` (`lib/stats-signal.ts`, SG 3.8, score 3.6)
is the per-round spread the ranked plot uses for a player with too few rounds of
their own.
