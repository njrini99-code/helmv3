-- Move citext and pg_trgm out of the public schema (Supabase security advisor
-- "extension_in_public"). Extensions in public put their functions and
-- operators on the Data API's search path; Supabase's convention is the
-- `extensions` schema, where the other extensions here already live.
--
-- What references them:
--   * citext: the column crm_email_suppressions.email, and one cast in
--     write_suppression_on_unsubscribe(), which runs with search_path
--     'public, pg_temp' and so would no longer resolve a bare `citext` once
--     the type moves. The function is redefined below with the cast qualified.
--   * pg_trgm: one index opclass (idx_emails_subject_trgm). ALTER EXTENSION
--     moves the opclass with it; the index is unchanged. Nothing calls
--     similarity() or the % operators.
-- Columns and indexes follow the type and opclass automatically: no rewrite,
-- no lock beyond the catalog update.
--
-- ROLLBACK:
--   ALTER EXTENSION citext SET SCHEMA public;
--   ALTER EXTENSION pg_trgm SET SCHEMA public;
--   (then re-run the previous definition of write_suppression_on_unsubscribe,
--   with the bare ::citext cast, from supabase/schemas/functions/public.sql
--   at the commit before this one)
--
-- VERIFY: SELECT 1 FROM pg_extension e
-- VERIFY:   JOIN pg_namespace n ON n.oid = e.extnamespace
-- VERIFY:   WHERE e.extname = 'citext' AND n.nspname = 'extensions';
-- VERIFY: SELECT 1 FROM pg_extension e
-- VERIFY:   JOIN pg_namespace n ON n.oid = e.extnamespace
-- VERIFY:   WHERE e.extname = 'pg_trgm' AND n.nspname = 'extensions';
-- VERIFY: SELECT 1 FROM pg_proc p
-- VERIFY:   WHERE p.proname = 'write_suppression_on_unsubscribe'
-- VERIFY:   AND pg_get_functiondef(p.oid) LIKE '%extensions.citext%';

ALTER EXTENSION citext SET SCHEMA extensions;
ALTER EXTENSION pg_trgm SET SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.write_suppression_on_unsubscribe()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.event_type = 'email.unsubscribed' AND NEW.recipient_email IS NOT NULL THEN
    INSERT INTO crm_email_suppressions (email, reason, source, metadata, suppressed_at)
    VALUES (
      NEW.recipient_email::extensions.citext,
      'unsubscribed',
      'resend_webhook',
      jsonb_build_object('email_id', NEW.resend_message_id, 'event_id', NEW.id),
      NEW.occurred_at
    )
    ON CONFLICT (email, reason) DO NOTHING;

    UPDATE crm_coaches c
       SET email_status = 'unsubscribed', updated_at = now()
      FROM crm_contact_log cl
     WHERE cl.id = NEW.contact_log_id AND cl.coach_id = c.id;
  END IF;
  RETURN NEW;
END;
$$;
