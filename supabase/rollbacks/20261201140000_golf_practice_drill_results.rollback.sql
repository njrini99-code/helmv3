-- ROLLBACK for supabase/migrations/20261201140000_golf_practice_drill_results.sql
--
-- Forward change (held; applied only to the local stack when this file was
-- written): golf_team_drills.score_format and its check, the table
-- golf_practice_drill_results, and the functions
-- golf_practice_plan_scored_drills(uuid) and
-- golf_practice_drill_result_record(uuid, text, uuid, uuid, integer).
--
-- Prior state: none of these existed; nothing else was changed, so dropping
-- them restores it exactly.
--
-- WHAT THIS ROLLBACK COSTS: every recorded drill result and every drill's
-- score format is deleted. Export them first if they are wanted:
--   select * from public.golf_practice_drill_results;
--   select id, score_format from public.golf_team_drills
--    where score_format is not null;
-- An app build that calls the functions then shows scoring as unavailable
-- (PGRST202) and hides it; nothing else in Practice changes.

SET lock_timeout = '3s';

DROP FUNCTION IF EXISTS public.golf_practice_drill_result_record(
    uuid, text, uuid, uuid, integer
);
DROP FUNCTION IF EXISTS public.golf_practice_plan_scored_drills(uuid);
DROP TABLE IF EXISTS public.golf_practice_drill_results;
ALTER TABLE public.golf_team_drills
DROP CONSTRAINT IF EXISTS golf_team_drills_score_format_shape;
ALTER TABLE public.golf_team_drills DROP COLUMN IF EXISTS score_format;
