-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Practice RULES.md F6, scheduled publish (owner 2026-12-01: "Publish at 8 PM
--   the night before", cancellable until it fires).
-- WHY: A coach picks a time in the publish confirm. A minute cron
--   (/api/cron/practice-scheduled-publish) publishes the plan's saved draft
--   then, through the same publish function and the same server checks as a
--   manual publish, and tells players the same way.
-- WHAT: (1) golf_practice_plans gains publish_at (timestamptz) and
--   publish_at_set_by (the auth user id of the coach who set it, as
--   golf_practice_plan_versions.published_by holds), both null or both set,
--   with a partial index for the cron's due read.
--   (2) A BEFORE UPDATE trigger clears both whenever published_version moves:
--   a manual publish, Run's shift, Discard edits and the scheduled publish
--   itself all clear the schedule.
--   (3) golf_practice_plan_set_publish_at(uuid, timestamptz): a coach sets,
--   changes or (with null) cancels the time. It refuses a time not in the
--   future, or at or after the practice's start, a cancelled or all-day
--   practice, a make-up, and a published plan with no edits to publish. It
--   does not bump version, so the builder's next save is not read as stale.
--   (4) golf_practice_plan_publish_scheduled(uuid, integer, jsonb, boolean):
--   service_role only. Locks the plan (SKIP LOCKED), refuses one that is not
--   due ('practice_plan_not_due': another run has it, or it was cancelled) or
--   saved since the cron read it ('practice_plan_stale', the next tick tries
--   again), then publishes it as the coach who set it: the request's sub is
--   set to that coach for this transaction and golf_practice_plan_publish runs
--   unchanged, so its coach check, body check, recipients and published_by
--   (RULES R19) are the manual publish's. A coach who has left the team is
--   refused there ('practice_plan_forbidden').
-- WHO: (3) authenticated and service_role; (4) service_role only. No table
--   grant changes: authenticated still has only SELECT and DELETE on plans.
-- ORDER: After 20261026010600 (golf_practice_plan_publish). Independent of
--   20261201090000 and 20261201090100. Safe before the app: the cron answers
--   200 and does nothing while the column or functions are missing, and the
--   builder shows "Publish at" only when the plan row carries publish_at.
-- RISK: Low. Two nullable columns with no default (catalog-only change), one
--   partial index on a small table, one trigger, two functions. ACCESS
--   EXCLUSIVE on golf_practice_plans for milliseconds under lock_timeout 3s.
-- ROLLBACK: supabase/rollbacks/
--   20261201100000_golf_practice_plan_scheduled_publish.rollback.sql
-- VERIFY: SELECT 1 FROM information_schema.columns WHERE table_schema =
-- VERIFY: 'public' AND table_name = 'golf_practice_plans' AND column_name IN
-- VERIFY: ('publish_at', 'publish_at_set_by') HAVING count(*) = 2;
-- VERIFY: SELECT 1 FROM pg_catalog.pg_proc WHERE pronamespace =
-- VERIFY: 'public'::regnamespace AND proname IN
-- VERIFY: ('golf_practice_plan_set_publish_at',
-- VERIFY: 'golf_practice_plan_publish_scheduled',
-- VERIFY: 'golf_practice_plan_clear_publish_at') AND 'search_path=""' = ANY
-- VERIFY: (proconfig) HAVING count(*) = 3;
-- VERIFY: SELECT 1 WHERE has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_set_publish_at(uuid, timestamptz)',
-- VERIFY: 'EXECUTE') AND NOT has_function_privilege('anon',
-- VERIFY: 'public.golf_practice_plan_set_publish_at(uuid, timestamptz)',
-- VERIFY: 'EXECUTE') AND NOT has_function_privilege('authenticated',
-- VERIFY: 'public.golf_practice_plan_publish_scheduled(uuid, integer, jsonb,
-- VERIFY: boolean)', 'EXECUTE') AND has_function_privilege('service_role',
-- VERIFY: 'public.golf_practice_plan_publish_scheduled(uuid, integer, jsonb,
-- VERIFY: boolean)', 'EXECUTE');
-- VERIFY: SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid =
-- VERIFY: 'public.golf_practice_plans'::regclass AND tgname =
-- VERIFY: 'golf_practice_plans_publish_at_clear' AND NOT tgisinternal;

-- No BEGIN or COMMIT in this file: db:apply runs the whole file and its ledger
-- row in one transaction.
SET lock_timeout = '3s';

ALTER TABLE public.golf_practice_plans
ADD COLUMN IF NOT EXISTS publish_at timestamptz,
ADD COLUMN IF NOT EXISTS publish_at_set_by uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
     WHERE conrelid = 'public.golf_practice_plans'::regclass
       AND conname = 'golf_practice_plans_publish_at_shape'
  ) THEN
    ALTER TABLE public.golf_practice_plans
      ADD CONSTRAINT golf_practice_plans_publish_at_shape
      CHECK ((publish_at IS NULL) = (publish_at_set_by IS NULL));
  END IF;
END;
$$;

-- CONCURRENTLY cannot run inside db:apply's transaction; golf_practice_plans is a small
-- table and the index is partial (only scheduled plans), so the build lock is brief.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS golf_practice_plans_publish_at_idx
ON public.golf_practice_plans (publish_at) WHERE publish_at IS NOT NULL;

-- (2) Any publish, and any take-down, clears the schedule. Take-down never
--   moves published_version, so it is watched too: otherwise the cron would
--   publish a plan the coach took down and tell its players again.
CREATE OR REPLACE FUNCTION public.golf_practice_plans_publish_at_clear()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.published_version IS DISTINCT FROM OLD.published_version
      OR NEW.taken_down_at IS DISTINCT FROM OLD.taken_down_at THEN
    NEW.publish_at := NULL;
    NEW.publish_at_set_by := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.golf_practice_plans_publish_at_clear()
FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS golf_practice_plans_publish_at_clear
ON public.golf_practice_plans;
CREATE TRIGGER golf_practice_plans_publish_at_clear
BEFORE UPDATE OF published_version, taken_down_at
ON public.golf_practice_plans
FOR EACH ROW EXECUTE FUNCTION public.golf_practice_plans_publish_at_clear();

-- (3) Set, change or cancel (null) the time.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_set_publish_at(
    p_plan_id uuid,
    p_publish_at timestamptz
)
RETURNS timestamptz
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_plan public.golf_practice_plans%ROWTYPE;
  v_event public.golf_events%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'practice_plan_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_plan
      FROM public.golf_practice_plans p WHERE p.id = p_plan_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_golf_team_coach(v_plan.team_id) THEN
    RAISE EXCEPTION 'practice_plan_forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_publish_at IS NULL THEN
    UPDATE public.golf_practice_plans p
       SET publish_at = NULL, publish_at_set_by = NULL
     WHERE p.id = v_plan.id;
    RETURN NULL;
  END IF;

  IF v_plan.kind <> 'event' THEN
    RAISE EXCEPTION 'practice_plan_schedule_kind';
  END IF;
  IF v_plan.status = 'published' AND NOT v_plan.edited_after_publish THEN
    RAISE EXCEPTION 'practice_plan_schedule_nothing';
  END IF;
  SELECT * INTO v_event FROM public.golf_events e WHERE e.id = v_plan.event_id;
  IF v_event.status = 'cancelled' OR v_event.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'practice_plan_event_cancelled';
  END IF;
  IF COALESCE(v_event.all_day, false) THEN
    RAISE EXCEPTION 'practice_plan_all_day';
  END IF;
  IF p_publish_at <= pg_catalog.now() THEN
    RAISE EXCEPTION 'practice_plan_schedule_past';
  END IF;
  IF p_publish_at >= v_event.start_time THEN
    RAISE EXCEPTION 'practice_plan_schedule_late';
  END IF;

  UPDATE public.golf_practice_plans p
     SET publish_at = p_publish_at, publish_at_set_by = v_uid
   WHERE p.id = v_plan.id;
  RETURN p_publish_at;
END;
$$;

-- (4) The cron's publish, as the coach who set the time.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_publish_scheduled(
    p_plan_id uuid,
    p_expected_version integer,
    p_changes jsonb,
    p_notified boolean
)
RETURNS TABLE (
    published_version integer, published_at timestamptz,
    document_id uuid, first_publish boolean, recipients jsonb
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_plan public.golf_practice_plans%ROWTYPE;
  v_event public.golf_events%ROWTYPE;
BEGIN
  SELECT * INTO v_plan
      FROM public.golf_practice_plans p
     WHERE p.id = p_plan_id
       AND p.publish_at IS NOT NULL
       AND p.publish_at <= pg_catalog.now()
       FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'practice_plan_not_due';
  END IF;
  IF p_expected_version IS DISTINCT FROM v_plan.version THEN
    RAISE EXCEPTION 'practice_plan_stale';
  END IF;
  -- A practice called off (either flag) or already started since the time
  --   was set is never published: the refusal has a reason, so the cron
  --   clears the schedule and tells the coach once.
  SELECT * INTO v_event FROM public.golf_events e WHERE e.id = v_plan.event_id;
  IF NOT FOUND OR v_event.status = 'cancelled'
      OR v_event.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'practice_plan_event_cancelled';
  END IF;
  IF v_event.start_time <= pg_catalog.now() THEN
    RAISE EXCEPTION 'practice_plan_schedule_late';
  END IF;
  -- The publish below reads auth.uid(): for this transaction only, the
  --   request is the coach who set the time (both the claims object and the
  --   older single-claim setting, whichever auth.uid() reads).
  PERFORM pg_catalog.set_config('request.jwt.claims',
      pg_catalog.jsonb_build_object('sub', v_plan.publish_at_set_by,
          'role', 'authenticated')::text, true);
  PERFORM pg_catalog.set_config('request.jwt.claim.sub',
      v_plan.publish_at_set_by::text, true);
  RETURN QUERY
    SELECT * FROM public.golf_practice_plan_publish(p_plan_id,
        p_expected_version, p_changes, p_notified);
END;
$$;

-- The cron clears a schedule it will not publish (a problem in the plan, or a
--   refusal that a retry won't change), and learns who to tell. Only the run
--   that clears it gets a row, so the coach is told once.
CREATE OR REPLACE FUNCTION public.golf_practice_plan_clear_publish_at(
    p_plan_id uuid,
    p_publish_at timestamptz
)
RETURNS uuid
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH cleared AS (
    SELECT p.id, p.publish_at_set_by
      FROM public.golf_practice_plans p
     WHERE p.id = p_plan_id AND p.publish_at = p_publish_at
       FOR UPDATE
  ), done AS (
    UPDATE public.golf_practice_plans p
       SET publish_at = NULL, publish_at_set_by = NULL
      FROM cleared c
     WHERE p.id = c.id
    RETURNING c.publish_at_set_by
  )
  SELECT publish_at_set_by FROM done;
$$;

REVOKE ALL ON FUNCTION public.golf_practice_plan_set_publish_at(
    uuid, timestamptz
)
FROM public, anon;
GRANT EXECUTE
ON FUNCTION public.golf_practice_plan_set_publish_at(uuid, timestamptz)
TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.golf_practice_plan_publish_scheduled(
    uuid, integer,
    jsonb, boolean
) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_publish_scheduled(
    uuid,
    integer, jsonb, boolean
) TO service_role;
REVOKE ALL ON FUNCTION public.golf_practice_plan_clear_publish_at(
    uuid,
    timestamptz
) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.golf_practice_plan_clear_publish_at(
    uuid,
    timestamptz
) TO service_role;
