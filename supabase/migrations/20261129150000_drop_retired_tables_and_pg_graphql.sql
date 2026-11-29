-- DECLARATIVE: exempt drops retired tables (their declarations are removed
-- from supabase/schemas in the same PR, as are the search_path pins on
-- helm_private.golf_pin_limit and golf_pins_lock); the three helm_private
-- undo tables it puts row-level security on were never declared there.
--
-- STATUS: WRITTEN 29 Nov 2026. Applied to production only through the
--   db-apply workflow, on the owner's yes of 29 Nov 2026 to cleanup steps 1
--   to 4 (copy every table to a file first, then this PR and the apply).
--
-- Apply: npm run db:apply --
--   supabase/migrations/20261129150000_drop_retired_tables_and_pg_graphql.sql
--
-- What, in four steps:
--   1. Drops the graveyard schema and its 34 retired tables (legacy Lift Lab,
--      dead stat and cache tables and two admin telemetry tables, moved there
--      by 20260704060000, 20260704070000, 20260704090000 and
--      20261023151000), with their 104 policies, and the one table in the
--      archive schema, archive.golf_events_momentic_20260731. The archive
--      schema itself stays.
--   2. Drops five one-off backup tables in public:
--      backup_ci_junk_rounds_20260821, backup_class_semester_20260813,
--      backup_prevyear_classes_20260821, crm_email_templates_backup_20260720
--      and schema_migrations_pruned_20260820.
--   3. Pins search_path to '' on helm_private.golf_pin_limit() and
--      helm_private.golf_pins_lock(uuid, uuid) (advisor
--      function_search_path_mutable; both bodies only call pg_catalog), and
--      turns on row-level security for three helm_private undo tables that
--      had it off: golf_conversation_participants_pre_backfill_20261115,
--      golf_rounds_tee_backfill_20261031 and
--      golf_team_backfill_removals_20261115. helm_private is not exposed
--      through the API and only postgres (the owner, which bypasses RLS)
--      reads them, so nothing changes for the undo scripts. All seven undo
--      tables stay.
--   4. Drops the pg_graphql extension. The app reads Supabase through
--      PostgREST, never /graphql/v1. Supabase's own sql_drop event trigger
--      puts a placeholder graphql_public.graphql() back that answers
--      "pg_graphql extension is not enabled". This closes the advisor's
--      pg_graphql_anon_table_exposed and pg_graphql_authenticated_table_exposed
--      findings. Undo: create extension pg_graphql; (Database > Extensions).
--
-- Copy first: every row of all 40 tables is in
--   restore-dropped-tables.sql (project files, folder
--   supabase-cleanup-2026-11-29; sha256
--   b1b5f732ec6444e8e3f391ed7e77dd908d066d6516be0dadab02de976af7d09e). It
--   recreates the tables, their 300 rows, constraints, indexes, 104 policies,
--   grants and comments in one transaction. Rehearsed on a scratch
--   Postgres 16 with stub tables; the restored rows hash to exactly what
--   production held on 29 Nov 2026 (table by table, below).
--
-- Fails closed: the guard below hashes each table that still has rows and
--   stops the whole migration if any differs from the copy. A table with no
--   rows, or not there at all (a stack rebuilt from migrations), has nothing
--   to lose and passes. Nothing outside these 40 tables references them: no
--   foreign key, view, trigger, publication or function (read 29 Nov 2026),
--   and DROP TABLE / DROP SCHEMA below run without CASCADE, so anything that
--   did would stop the migration too.
--
-- Risk: LOW. The file runs in db:apply's one transaction under
--   lock_timeout '3s'. Dropping the graveyard tables also drops their foreign
--   keys, which briefly locks the live tables they point at until commit:
--   auth.users, public.users, golf_players, golf_teams, golf_predictions and
--   the baseball teams, players, coaches, events, games, exercises,
--   import_runs and stat_sources tables. Nothing heavy runs inside that
--   window, so it is milliseconds; if a lock is not granted within 3s the
--   whole file rolls back and nothing changes.
--
-- After applying: types-regen picks up the removed public tables (or run it
--   from the Actions tab).
--
-- ROLLBACK: steps 1 and 2: run restore-dropped-tables.sql (above) as
-- ROLLBACK: postgres; it is one transaction and puts back all 40 tables with
-- ROLLBACK: their rows, policies and grants. It holds production rows, so it
-- ROLLBACK: stays in project files, not in this repo.
-- ROLLBACK: step 3: alter function helm_private.golf_pin_limit() reset
-- ROLLBACK: search_path; the same for golf_pins_lock(uuid, uuid); and alter
-- ROLLBACK: table ... disable row level security on the three undo tables.
-- ROLLBACK: step 4: create extension pg_graphql;
--
-- VERIFY: select 1 where to_regnamespace('graveyard') is null
-- VERIFY:   and to_regclass('archive.golf_events_momentic_20260731') is null
-- VERIFY:   and to_regnamespace('archive') is not null;
-- VERIFY: select 1 where to_regclass('public.backup_ci_junk_rounds_20260821') is null
-- VERIFY:   and to_regclass('public.backup_class_semester_20260813') is null
-- VERIFY:   and to_regclass('public.backup_prevyear_classes_20260821') is null
-- VERIFY:   and to_regclass('public.crm_email_templates_backup_20260720') is null
-- VERIFY:   and to_regclass('public.schema_migrations_pruned_20260820') is null;
-- VERIFY: select 1 from pg_proc p
-- VERIFY:   where p.oid in ('helm_private.golf_pin_limit()'::regprocedure,
-- VERIFY:   'helm_private.golf_pins_lock(uuid,uuid)'::regprocedure)
-- VERIFY:   and p.proconfig @> array['search_path=""']
-- VERIFY:   having count(*) = 2;
-- VERIFY: select 1 from pg_class c
-- VERIFY:   where c.relnamespace = 'helm_private'::regnamespace
-- VERIFY:   and c.relname in ('golf_conversation_participants_pre_backfill_20261115',
-- VERIFY:   'golf_rounds_tee_backfill_20261031', 'golf_team_backfill_removals_20261115')
-- VERIFY:   and c.relrowsecurity
-- VERIFY:   having count(*) = 3;
-- VERIFY: select 1 where not exists (select 1 from pg_extension
-- VERIFY:   where extname = 'pg_graphql');

SET LOCAL lock_timeout = '3s';

-- Guard: the copy must still hold every row that is about to be dropped.
-- Hash = md5 of the rows as text, sorted with the C collation, one per line,
-- under the output settings set here (transaction-local).
DO $guard$
DECLARE
  expected CONSTANT jsonb := '{
    "archive.golf_events_momentic_20260731": ["eb10aee6d3d619f7e794fe96941e0ea7", 54],
    "graveyard.baseball_lift_assignments": ["96788e9d53b3ab8605a19707bdd24653", 44],
    "graveyard.baseball_lift_results": ["59b60dbca2bf73300cd1f2d9a909ed1e", 22],
    "graveyard.baseball_readiness_checkins": ["ef8ddc0475404d1acd5f32ccb2158030", 22],
    "graveyard.golf_validations": ["635161eedaac5ad08f50d17720e8a65b", 3],
    "public.backup_ci_junk_rounds_20260821": ["be088be43564c4432ade9374e4bbfb1f", 37],
    "public.backup_class_semester_20260813": ["814798f31d2bb265606a3336eb1e341c", 67],
    "public.backup_prevyear_classes_20260821": ["b202bce902b17d35ce461a533197090c", 11],
    "public.crm_email_templates_backup_20260720": ["4237c6ff7f9fb41ffe1f7c28923218f7", 40]
  }'::jsonb;
  tables CONSTANT text[] := ARRAY[
    'archive.golf_events_momentic_20260731',
    'graveyard.admin_api_perf_log',
    'graveyard.admin_client_errors',
    'graveyard.baseball_availability_statuses',
    'graveyard.baseball_bodyweight_entries',
    'graveyard.baseball_import_field_mappings',
    'graveyard.baseball_lift_assignments',
    'graveyard.baseball_lift_days',
    'graveyard.baseball_lift_exercise_substitutions',
    'graveyard.baseball_lift_exercises',
    'graveyard.baseball_lift_import_rows',
    'graveyard.baseball_lift_import_runs',
    'graveyard.baseball_lift_prescriptions',
    'graveyard.baseball_lift_program_assignments',
    'graveyard.baseball_lift_programs',
    'graveyard.baseball_lift_results',
    'graveyard.baseball_lift_sections',
    'graveyard.baseball_lift_session_exercises',
    'graveyard.baseball_lift_sessions',
    'graveyard.baseball_lift_set_results',
    'graveyard.baseball_lift_weeks',
    'graveyard.baseball_readiness_checkins',
    'graveyard.baseball_soreness_maps',
    'graveyard.baseball_stat_facts',
    'graveyard.baseball_strength_group_audit',
    'graveyard.baseball_strength_group_members',
    'graveyard.baseball_strength_groups',
    'graveyard.baseball_strength_maxes',
    'graveyard.baseball_strength_prs',
    'graveyard.crm_activity_log',
    'graveyard.golf_percentile_cache',
    'graveyard.golf_player_attendance_stats',
    'graveyard.golf_player_baselines',
    'graveyard.golf_tracer_health_snapshot',
    'graveyard.golf_validations',
    'public.backup_ci_junk_rounds_20260821',
    'public.backup_class_semester_20260813',
    'public.backup_prevyear_classes_20260821',
    'public.crm_email_templates_backup_20260720',
    'public.schema_migrations_pruned_20260820'
  ];
  t text;
  n bigint;
  h text;
BEGIN
  PERFORM set_config('TimeZone', 'UTC', true);
  PERFORM set_config('DateStyle', 'ISO, MDY', true);
  PERFORM set_config('IntervalStyle', 'postgres', true);
  PERFORM set_config('extra_float_digits', '1', true);
  FOREACH t IN ARRAY tables LOOP
    CONTINUE WHEN to_regclass(t) IS NULL;
    EXECUTE format(
      'SELECT count(*), md5(coalesce(string_agg(x::text, E''\n'' ORDER BY x::text COLLATE "C"), '''')) FROM %s x',
      t::regclass)
      INTO n, h;
    CONTINUE WHEN n = 0;
    IF expected -> t IS NULL
       OR h IS DISTINCT FROM expected -> t ->> 0
       OR n <> (expected -> t ->> 1)::bigint THEN
      RAISE EXCEPTION 'cleanup guard: % no longer matches the copy (% rows, hash %); nothing was dropped', t, n, h;
    END IF;
  END LOOP;
END
$guard$;

-- Step 1. The graveyard tables' policies, named one by one so the
-- ledger-vs-catalog check (scripts/db/check-ledger-vs-catalog.mjs) sees the
-- policies that earlier migrations created as dropped, not missing. IF EXISTS
-- because a stack rebuilt from migrations lacks some of these tables.
DROP POLICY IF EXISTS "Service role only for api perf log" ON graveyard.admin_api_perf_log;
DROP POLICY IF EXISTS "Admins can read all client errors" ON graveyard.admin_client_errors;
DROP POLICY IF EXISTS "Users can insert own client errors" ON graveyard.admin_client_errors;
DROP POLICY IF EXISTS bas_delete ON graveyard.baseball_availability_statuses;
DROP POLICY IF EXISTS bas_insert ON graveyard.baseball_availability_statuses;
DROP POLICY IF EXISTS bas_select ON graveyard.baseball_availability_statuses;
DROP POLICY IF EXISTS bas_update ON graveyard.baseball_availability_statuses;
DROP POLICY IF EXISTS bbw_delete ON graveyard.baseball_bodyweight_entries;
DROP POLICY IF EXISTS bbw_insert ON graveyard.baseball_bodyweight_entries;
DROP POLICY IF EXISTS bbw_select ON graveyard.baseball_bodyweight_entries;
DROP POLICY IF EXISTS bbw_update ON graveyard.baseball_bodyweight_entries;
DROP POLICY IF EXISTS baseball_import_field_mappings_delete ON graveyard.baseball_import_field_mappings;
DROP POLICY IF EXISTS baseball_import_field_mappings_insert ON graveyard.baseball_import_field_mappings;
DROP POLICY IF EXISTS baseball_import_field_mappings_select ON graveyard.baseball_import_field_mappings;
DROP POLICY IF EXISTS baseball_import_field_mappings_update ON graveyard.baseball_import_field_mappings;
DROP POLICY IF EXISTS baseball_lift_assignments_delete ON graveyard.baseball_lift_assignments;
DROP POLICY IF EXISTS baseball_lift_assignments_insert ON graveyard.baseball_lift_assignments;
DROP POLICY IF EXISTS baseball_lift_assignments_select ON graveyard.baseball_lift_assignments;
DROP POLICY IF EXISTS baseball_lift_assignments_update ON graveyard.baseball_lift_assignments;
DROP POLICY IF EXISTS bld_all ON graveyard.baseball_lift_days;
DROP POLICY IF EXISTS bles_delete ON graveyard.baseball_lift_exercise_substitutions;
DROP POLICY IF EXISTS bles_insert ON graveyard.baseball_lift_exercise_substitutions;
DROP POLICY IF EXISTS bles_select ON graveyard.baseball_lift_exercise_substitutions;
DROP POLICY IF EXISTS bles_update ON graveyard.baseball_lift_exercise_substitutions;
DROP POLICY IF EXISTS ble_delete ON graveyard.baseball_lift_exercises;
DROP POLICY IF EXISTS ble_insert ON graveyard.baseball_lift_exercises;
DROP POLICY IF EXISTS ble_select ON graveyard.baseball_lift_exercises;
DROP POLICY IF EXISTS ble_update ON graveyard.baseball_lift_exercises;
DROP POLICY IF EXISTS blirw_all ON graveyard.baseball_lift_import_rows;
DROP POLICY IF EXISTS blir_delete ON graveyard.baseball_lift_import_runs;
DROP POLICY IF EXISTS blir_insert ON graveyard.baseball_lift_import_runs;
DROP POLICY IF EXISTS blir_select ON graveyard.baseball_lift_import_runs;
DROP POLICY IF EXISTS blir_update ON graveyard.baseball_lift_import_runs;
DROP POLICY IF EXISTS blpr_all ON graveyard.baseball_lift_prescriptions;
DROP POLICY IF EXISTS blpa_delete ON graveyard.baseball_lift_program_assignments;
DROP POLICY IF EXISTS blpa_insert ON graveyard.baseball_lift_program_assignments;
DROP POLICY IF EXISTS blpa_select ON graveyard.baseball_lift_program_assignments;
DROP POLICY IF EXISTS blpa_update ON graveyard.baseball_lift_program_assignments;
DROP POLICY IF EXISTS blp_delete ON graveyard.baseball_lift_programs;
DROP POLICY IF EXISTS blp_insert ON graveyard.baseball_lift_programs;
DROP POLICY IF EXISTS blp_select ON graveyard.baseball_lift_programs;
DROP POLICY IF EXISTS blp_update ON graveyard.baseball_lift_programs;
DROP POLICY IF EXISTS baseball_lift_results_delete ON graveyard.baseball_lift_results;
DROP POLICY IF EXISTS baseball_lift_results_insert ON graveyard.baseball_lift_results;
DROP POLICY IF EXISTS baseball_lift_results_select ON graveyard.baseball_lift_results;
DROP POLICY IF EXISTS baseball_lift_results_update ON graveyard.baseball_lift_results;
DROP POLICY IF EXISTS blsec_all ON graveyard.baseball_lift_sections;
DROP POLICY IF EXISTS blse_delete ON graveyard.baseball_lift_session_exercises;
DROP POLICY IF EXISTS blse_insert ON graveyard.baseball_lift_session_exercises;
DROP POLICY IF EXISTS blse_select ON graveyard.baseball_lift_session_exercises;
DROP POLICY IF EXISTS blse_update ON graveyard.baseball_lift_session_exercises;
DROP POLICY IF EXISTS blsess_delete ON graveyard.baseball_lift_sessions;
DROP POLICY IF EXISTS blsess_insert ON graveyard.baseball_lift_sessions;
DROP POLICY IF EXISTS blsess_select ON graveyard.baseball_lift_sessions;
DROP POLICY IF EXISTS blsess_update ON graveyard.baseball_lift_sessions;
DROP POLICY IF EXISTS blsr_delete ON graveyard.baseball_lift_set_results;
DROP POLICY IF EXISTS blsr_insert ON graveyard.baseball_lift_set_results;
DROP POLICY IF EXISTS blsr_select ON graveyard.baseball_lift_set_results;
DROP POLICY IF EXISTS blsr_update ON graveyard.baseball_lift_set_results;
DROP POLICY IF EXISTS blw_all ON graveyard.baseball_lift_weeks;
DROP POLICY IF EXISTS baseball_readiness_checkins_delete ON graveyard.baseball_readiness_checkins;
DROP POLICY IF EXISTS baseball_readiness_checkins_insert ON graveyard.baseball_readiness_checkins;
DROP POLICY IF EXISTS baseball_readiness_checkins_select ON graveyard.baseball_readiness_checkins;
DROP POLICY IF EXISTS baseball_readiness_checkins_update ON graveyard.baseball_readiness_checkins;
DROP POLICY IF EXISTS bsm_delete ON graveyard.baseball_soreness_maps;
DROP POLICY IF EXISTS bsm_insert ON graveyard.baseball_soreness_maps;
DROP POLICY IF EXISTS bsm_select ON graveyard.baseball_soreness_maps;
DROP POLICY IF EXISTS bsm_update ON graveyard.baseball_soreness_maps;
DROP POLICY IF EXISTS baseball_stat_facts_delete ON graveyard.baseball_stat_facts;
DROP POLICY IF EXISTS baseball_stat_facts_insert ON graveyard.baseball_stat_facts;
DROP POLICY IF EXISTS baseball_stat_facts_select ON graveyard.baseball_stat_facts;
DROP POLICY IF EXISTS baseball_stat_facts_update ON graveyard.baseball_stat_facts;
DROP POLICY IF EXISTS baseball_strength_group_audit_insert ON graveyard.baseball_strength_group_audit;
DROP POLICY IF EXISTS baseball_strength_group_audit_select ON graveyard.baseball_strength_group_audit;
DROP POLICY IF EXISTS bsgm_delete ON graveyard.baseball_strength_group_members;
DROP POLICY IF EXISTS bsgm_insert ON graveyard.baseball_strength_group_members;
DROP POLICY IF EXISTS bsgm_select ON graveyard.baseball_strength_group_members;
DROP POLICY IF EXISTS bsgm_update ON graveyard.baseball_strength_group_members;
DROP POLICY IF EXISTS bsg_delete ON graveyard.baseball_strength_groups;
DROP POLICY IF EXISTS bsg_insert ON graveyard.baseball_strength_groups;
DROP POLICY IF EXISTS bsg_select ON graveyard.baseball_strength_groups;
DROP POLICY IF EXISTS bsg_update ON graveyard.baseball_strength_groups;
DROP POLICY IF EXISTS bmax_delete ON graveyard.baseball_strength_maxes;
DROP POLICY IF EXISTS bmax_insert ON graveyard.baseball_strength_maxes;
DROP POLICY IF EXISTS bmax_select ON graveyard.baseball_strength_maxes;
DROP POLICY IF EXISTS bmax_update ON graveyard.baseball_strength_maxes;
DROP POLICY IF EXISTS bpr_delete ON graveyard.baseball_strength_prs;
DROP POLICY IF EXISTS bpr_insert ON graveyard.baseball_strength_prs;
DROP POLICY IF EXISTS bpr_select ON graveyard.baseball_strength_prs;
DROP POLICY IF EXISTS bpr_update ON graveyard.baseball_strength_prs;
DROP POLICY IF EXISTS "Admins can insert activity log" ON graveyard.crm_activity_log;
DROP POLICY IF EXISTS "Admins can view activity log" ON graveyard.crm_activity_log;
DROP POLICY IF EXISTS percentile_select_coach ON graveyard.golf_percentile_cache;
DROP POLICY IF EXISTS percentile_select_player ON graveyard.golf_percentile_cache;
DROP POLICY IF EXISTS percentile_write_service ON graveyard.golf_percentile_cache;
DROP POLICY IF EXISTS "Coaches can view golf attendance stats" ON graveyard.golf_player_attendance_stats;
DROP POLICY IF EXISTS "Players can view their own attendance stats" ON graveyard.golf_player_attendance_stats;
DROP POLICY IF EXISTS baselines_select_coach ON graveyard.golf_player_baselines;
DROP POLICY IF EXISTS baselines_select_player ON graveyard.golf_player_baselines;
DROP POLICY IF EXISTS baselines_write_service ON graveyard.golf_player_baselines;
DROP POLICY IF EXISTS golf_tracer_health_snapshot_admin_read ON graveyard.golf_tracer_health_snapshot;
DROP POLICY IF EXISTS golf_tracer_health_snapshot_service_write ON graveyard.golf_tracer_health_snapshot;
DROP POLICY IF EXISTS "Coaches can view validations for their team players" ON graveyard.golf_validations;
DROP POLICY IF EXISTS "Service role can manage validations" ON graveyard.golf_validations;

-- No CASCADE: the 34 tables reference only each other and live tables, so
-- one statement drops them together, and anything else that depended on one
-- of them would stop the migration instead of being dropped with it.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS
  graveyard.admin_api_perf_log,
  graveyard.admin_client_errors,
  graveyard.baseball_availability_statuses,
  graveyard.baseball_bodyweight_entries,
  graveyard.baseball_import_field_mappings,
  graveyard.baseball_lift_assignments,
  graveyard.baseball_lift_days,
  graveyard.baseball_lift_exercise_substitutions,
  graveyard.baseball_lift_exercises,
  graveyard.baseball_lift_import_rows,
  graveyard.baseball_lift_import_runs,
  graveyard.baseball_lift_prescriptions,
  graveyard.baseball_lift_program_assignments,
  graveyard.baseball_lift_programs,
  graveyard.baseball_lift_results,
  graveyard.baseball_lift_sections,
  graveyard.baseball_lift_session_exercises,
  graveyard.baseball_lift_sessions,
  graveyard.baseball_lift_set_results,
  graveyard.baseball_lift_weeks,
  graveyard.baseball_readiness_checkins,
  graveyard.baseball_soreness_maps,
  graveyard.baseball_stat_facts,
  graveyard.baseball_strength_group_audit,
  graveyard.baseball_strength_group_members,
  graveyard.baseball_strength_groups,
  graveyard.baseball_strength_maxes,
  graveyard.baseball_strength_prs,
  graveyard.crm_activity_log,
  graveyard.golf_percentile_cache,
  graveyard.golf_player_attendance_stats,
  graveyard.golf_player_baselines,
  graveyard.golf_tracer_health_snapshot,
  graveyard.golf_validations;

-- RESTRICT (the default): fails if anything is still in the schema.
DROP SCHEMA IF EXISTS graveyard;

-- The archive schema's only table; its rows are in the restore file.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS archive.golf_events_momentic_20260731;

-- Step 2. One-off backup tables in public, rows in the restore file.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS
  public.backup_ci_junk_rounds_20260821,
  public.backup_class_semester_20260813,
  public.backup_prevyear_classes_20260821,
  public.crm_email_templates_backup_20260720,
  public.schema_migrations_pruned_20260820;

-- Step 3. search_path pins and row-level security on the undo tables.
ALTER FUNCTION helm_private.golf_pin_limit() SET search_path = '';
ALTER FUNCTION helm_private.golf_pins_lock(uuid, uuid) SET search_path = '';

ALTER TABLE IF EXISTS helm_private.golf_conversation_participants_pre_backfill_20261115
  ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS helm_private.golf_rounds_tee_backfill_20261031
  ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS helm_private.golf_team_backfill_removals_20261115
  ENABLE ROW LEVEL SECURITY;

-- Step 4. The GraphQL API.
DROP EXTENSION IF EXISTS pg_graphql;
