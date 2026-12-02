-- ROLLBACK for supabase/migrations/20261201100000_golf_practice_plan_scheduled_publish.sql
--
-- Forward change (held; applied only to the local stack when this was written):
-- adds golf_practice_plans.publish_at and publish_at_set_by with a check and a
-- partial index, the trigger golf_practice_plans_publish_at_clear and its
-- function, and the functions golf_practice_plan_set_publish_at,
-- golf_practice_plan_publish_scheduled and golf_practice_plan_clear_publish_at.
--
-- Prior state: none of these existed. Nothing in the forward file replaces an
-- existing object, so this rollback only drops what it added.
--
-- WHAT THIS ROLLBACK COSTS: every scheduled publish not yet fired is lost
-- silently (the coaches who set them are not told). Before running it, list
-- them and tell their coaches:
--   select id, team_id, publish_at, publish_at_set_by
--     from public.golf_practice_plans where publish_at is not null;
-- The app degrades on its own: the builder hides "Publish at" (the plan row has
-- no publish_at key) and the cron answers 200 doing nothing (42703 / PGRST202).
--
-- Run as postgres, in one transaction.

BEGIN;

SET LOCAL lock_timeout = '3s';

DROP FUNCTION IF EXISTS public.golf_practice_plan_clear_publish_at(uuid, timestamptz);
DROP FUNCTION IF EXISTS public.golf_practice_plan_publish_scheduled(uuid, integer, jsonb, boolean);
DROP FUNCTION IF EXISTS public.golf_practice_plan_set_publish_at(uuid, timestamptz);
DROP TRIGGER IF EXISTS golf_practice_plans_publish_at_clear ON public.golf_practice_plans;
DROP FUNCTION IF EXISTS public.golf_practice_plans_publish_at_clear();
DROP INDEX IF EXISTS public.golf_practice_plans_publish_at_idx;
ALTER TABLE public.golf_practice_plans
  DROP CONSTRAINT IF EXISTS golf_practice_plans_publish_at_shape,
  DROP COLUMN IF EXISTS publish_at_set_by,
  DROP COLUMN IF EXISTS publish_at;

COMMIT;
