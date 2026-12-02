-- Rollback for 20261201100000_golf_practice_line_done.sql (Practice F3,
--   own-work completion). Drops the write function, then the table. Every
--   "done" mark players made is lost; nothing else reads the table and no
--   other object depends on it. Ship an app build that no longer calls
--   setOwnWorkDone or reads golf_practice_plan_line_done first, or players'
--   checks say they couldn't save.
SET lock_timeout = '3s';

DROP FUNCTION IF EXISTS public.golf_practice_line_done_set(
    uuid, text, boolean
);
DROP TABLE IF EXISTS public.golf_practice_plan_line_done;
