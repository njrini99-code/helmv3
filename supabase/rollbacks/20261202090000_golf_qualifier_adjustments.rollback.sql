-- Rollback for 20261202090000_golf_qualifier_adjustments.sql (qualifiers audit 2026-12-02).
-- Drops the three functions and the two tables. Data lost: every coach score correction (with its note) and every
-- WD/DQ reason. The WD/DQ status itself stays on golf_qualifier_entries.status (an existing column); to put those
-- players back in the field as well, run the optional UPDATE at the end.
-- The app reads all of these as "missing" (PGRST202 / 42P01) and ranks as before the migration.
SET lock_timeout = '3s';

DROP FUNCTION IF EXISTS public.golf_qualifier_entrant_names(uuid[]);
DROP FUNCTION IF EXISTS public.golf_set_qualifier_entry_status(uuid, uuid, text, text);
DROP FUNCTION IF EXISTS public.golf_qualifier_corrected_scores(uuid[]);
DROP TABLE IF EXISTS public.golf_qualifier_entry_reasons;
DROP TABLE IF EXISTS public.golf_qualifier_score_corrections;

-- Optional: put every withdrawn or disqualified entrant back in the field.
-- UPDATE public.golf_qualifier_entries SET status = 'entered' WHERE status IN ('withdrawn', 'disqualified');

RESET lock_timeout;
