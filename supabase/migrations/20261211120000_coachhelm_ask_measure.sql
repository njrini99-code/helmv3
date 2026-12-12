-- STATUS: WRITTEN, NOT APPLIED (HOLD, see HELD.md).
-- Written 11 Dec 2026 (Ask measurement package, branch agent/ask-measure).
--   Production read the same day: about 66 Ask answers in 90 days and nothing
--   that says whether an answer helped; the model-call ledger had no cache
--   tokens, no time to first word, no surface and no stop reason.
--
-- Apply: npm run db:apply --
--   supabase/migrations/20261211120000_coachhelm_ask_measure.sql
--   after npm run test:rls passes (the pgTAP file is
--   supabase/tests/rls/coachhelm_ask_measure.sql).
--
-- What:
-- 1. public.golf_coachhelm_chat_feedback: a coach's or player's thumbs on one
--   Ask answer. rating up | down; reason optional, one of wrong_numbers,
--   didnt_answer, too_long, chart_unclear (with down) or great (with up).
--   One row per rater and message (a second tap changes it; Undo deletes it).
--   Exactly one owner: coach_id (with the conversation the answer is in) or
--   player_id (a player's Ask keeps no conversation yet, so conversation_id
--   may be null for a player). message_id has no foreign key: a player's
--   answer is not a stored row, and a coach's is checked by the insert policy.
-- 2. public.golf_coachhelm_llm_calls gains five nullable columns, written
--   with each chat turn: cache_read_tokens, cache_write_tokens,
--   first_text_ms, surface, stop_reason. No CHECK on them: a value the code
--   adds later must never make the ledger refuse a row.
--
-- RLS (feedback): enabled; one policy per command. A rater reads, changes
--   and deletes only their own rows (rater_user_id = auth.uid()). A coach
--   may write a row only for an assistant message in a conversation they own
--   (current_coach_id()); a player only as themselves (current_player_id()),
--   and when a conversation is named it must be theirs. anon revoked;
--   authenticated gets SELECT, INSERT, UPDATE, DELETE. The ledger's RLS is
--   unchanged (llm_calls_coach_read; rows are written with the service role).
--
-- Risk: LOW. One new table and five nullable columns with no default (a
--   catalog-only change; no rewrite, no scan). lock_timeout bounds the wait
--   for the ledger's lock at 3s. No existing row, policy or grant changes.
--
-- Code that writes it, and runs WITHOUT it:
--   src/app/golf/actions/coachhelm-feedback.ts (rateAnswer): on 42P01 or
--   PGRST205 the rating is `unavailable`, the thread keeps the choice on
--   screen and one log line keeps the rating and reason (no id, no words).
--   src/lib/coachhelm/v3/chat/ledger.ts: on 42703 or PGRST204 the ledger row
--   is written again without the five columns; every chat turn also stores
--   the same measures in its own row (ui_parts, `data-turn-measure`).
--   After applying, run npm run db:types; no deploy is needed or implied.
--
-- ORDER: after 20261110120000 and 20261101090200 (both applied).
--
-- VERIFY: select 1 where to_regclass('public.golf_coachhelm_chat_feedback') is not null;
-- VERIFY: select 1 where (select relrowsecurity from pg_catalog.pg_class
-- VERIFY:   where oid = 'public.golf_coachhelm_chat_feedback'::regclass);
-- VERIFY: select 1 where (select count(*) from pg_catalog.pg_policies
-- VERIFY:   where schemaname = 'public' and tablename = 'golf_coachhelm_chat_feedback') = 4;
-- VERIFY: select 1 where not has_table_privilege('anon',
-- VERIFY:   'public.golf_coachhelm_chat_feedback', 'SELECT');
-- VERIFY: select 1 where (select count(*) from information_schema.columns
-- VERIFY:   where table_schema = 'public' and table_name = 'golf_coachhelm_llm_calls'
-- VERIFY:   and column_name in ('cache_read_tokens', 'cache_write_tokens',
-- VERIFY:   'first_text_ms', 'surface', 'stop_reason')) = 5;
--
-- ROLLBACK (one transaction; supabase/rollbacks/
--   20261211120000_coachhelm_ask_measure.rollback.sql):
-- ROLLBACK: drop table if exists public.golf_coachhelm_chat_feedback;
-- ROLLBACK: alter table public.golf_coachhelm_llm_calls drop column if exists
--   cache_read_tokens, drop column if exists cache_write_tokens, drop column
--   if exists first_text_ms, drop column if exists surface, drop column if
--   exists stop_reason;
--   Cost of rolling back: every rating and the five ledger measures written
--   since are deleted. The app keeps working (see "runs WITHOUT it").

-- No BEGIN or COMMIT in this file: db:apply runs the whole file and its ledger
-- row in one transaction, and a COMMIT here would close that transaction
-- before the ledger row is written.
SET lock_timeout = '3s';

-- 1. The ledger's measurement columns. Nullable, no default: catalog only.
ALTER TABLE public.golf_coachhelm_llm_calls
ADD COLUMN IF NOT EXISTS cache_read_tokens integer NULL,
ADD COLUMN IF NOT EXISTS cache_write_tokens integer NULL,
ADD COLUMN IF NOT EXISTS first_text_ms integer NULL,
ADD COLUMN IF NOT EXISTS surface text NULL,
ADD COLUMN IF NOT EXISTS stop_reason text NULL;

COMMENT ON COLUMN public.golf_coachhelm_llm_calls.cache_read_tokens IS
'Chat turns: input tokens read from the prompt cache (sum over the turn''s calls).';
COMMENT ON COLUMN public.golf_coachhelm_llm_calls.cache_write_tokens IS
'Chat turns: input tokens written to the prompt cache (sum over the turn''s calls).';
COMMENT ON COLUMN public.golf_coachhelm_llm_calls.first_text_ms IS
'Chat turns: milliseconds from the request to the first word of the answer; null when it had none.';
COMMENT ON COLUMN public.golf_coachhelm_llm_calls.surface IS
'Chat turns: ask, quick_chat, practice_helper or player.';
COMMENT ON COLUMN public.golf_coachhelm_llm_calls.stop_reason IS
'Chat turns: how the turn ended (complete, awaiting_decision, refusal, truncated, aborted, error, none).';

-- 2. Thumbs on an answer.
CREATE TABLE IF NOT EXISTS public.golf_coachhelm_chat_feedback (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    rater_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (
        id
    ) ON DELETE CASCADE,
    coach_id uuid NULL REFERENCES public.golf_coaches (id) ON DELETE CASCADE,
    player_id uuid NULL REFERENCES public.golf_players (id) ON DELETE CASCADE,
    conversation_id uuid NULL REFERENCES public.golf_coachhelm_chat_conversations (
        id
    ) ON DELETE CASCADE,
    message_id uuid NOT NULL,
    rating text NOT NULL,
    reason text NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT golf_coachhelm_chat_feedback_rating_check CHECK (
        rating IN ('up', 'down')
    ),
    CONSTRAINT golf_coachhelm_chat_feedback_reason_check CHECK (
        reason IS NULL
        OR reason IN (
            'wrong_numbers', 'didnt_answer', 'too_long', 'chart_unclear', 'great'
        )
    ),
    -- great goes with up, every other reason with down.
    CONSTRAINT golf_coachhelm_chat_feedback_reason_fits CHECK (
        reason IS NULL OR (reason = 'great') = (rating = 'up')
    ),
    CONSTRAINT golf_coachhelm_chat_feedback_one_owner CHECK (
        (coach_id IS NULL) <> (player_id IS NULL)
    ),
    -- A coach's answer is always in a conversation.
    CONSTRAINT golf_coachhelm_chat_feedback_coach_conversation CHECK (
        coach_id IS NULL OR conversation_id IS NOT NULL
    ),
    CONSTRAINT golf_coachhelm_chat_feedback_one_per_rater UNIQUE (
        rater_user_id, message_id
    )
);

-- The foreign keys' own indexes (cascades and the advisor), and the report's week scan.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS golf_coachhelm_chat_feedback_conversation_idx
ON public.golf_coachhelm_chat_feedback (conversation_id)
WHERE conversation_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS golf_coachhelm_chat_feedback_coach_idx
ON public.golf_coachhelm_chat_feedback (coach_id)
WHERE coach_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS golf_coachhelm_chat_feedback_player_idx
ON public.golf_coachhelm_chat_feedback (player_id)
WHERE player_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS golf_coachhelm_chat_feedback_created_idx
ON public.golf_coachhelm_chat_feedback (created_at);

COMMENT ON TABLE public.golf_coachhelm_chat_feedback IS
'Thumbs on a CoachHelm Ask answer: up or down and an optional reason from a fixed set. Written only by the rater through rateAnswer (session client, RLS).'; -- noqa: LT05

ALTER TABLE public.golf_coachhelm_chat_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS golf_coachhelm_chat_feedback_select
ON public.golf_coachhelm_chat_feedback;
CREATE POLICY golf_coachhelm_chat_feedback_select
ON public.golf_coachhelm_chat_feedback
FOR SELECT TO authenticated
USING (rater_user_id = (SELECT auth.uid()));

-- Who may write a row: the rater as themselves, as the coach whose conversation holds the answer, or as the player.
DROP POLICY IF EXISTS golf_coachhelm_chat_feedback_insert
ON public.golf_coachhelm_chat_feedback;
CREATE POLICY golf_coachhelm_chat_feedback_insert
ON public.golf_coachhelm_chat_feedback
FOR INSERT TO authenticated
WITH CHECK (
    rater_user_id = (SELECT auth.uid())
    AND (
        (
            player_id IS NULL
            AND coach_id = (SELECT public.current_coach_id())
            AND EXISTS (
                SELECT 1
                FROM public.golf_coachhelm_chat_messages AS m
                INNER JOIN public.golf_coachhelm_chat_conversations AS c
                    ON m.conversation_id = c.id
                WHERE
                    m.id = golf_coachhelm_chat_feedback.message_id
                    AND m.conversation_id = golf_coachhelm_chat_feedback.conversation_id
                    AND m.role = 'assistant'
                    AND c.coach_id = (SELECT public.current_coach_id())
            )
        )
        OR (
            coach_id IS NULL
            AND player_id = (SELECT public.current_player_id())
            AND (
                conversation_id IS NULL
                OR EXISTS (
                    SELECT 1
                    FROM public.golf_coachhelm_chat_conversations AS c
                    WHERE
                        c.id = golf_coachhelm_chat_feedback.conversation_id
                        AND c.coach_id IS NULL
                        AND c.player_id = (SELECT public.current_player_id())
                )
            )
        )
    )
);

DROP POLICY IF EXISTS golf_coachhelm_chat_feedback_update
ON public.golf_coachhelm_chat_feedback;
CREATE POLICY golf_coachhelm_chat_feedback_update
ON public.golf_coachhelm_chat_feedback
FOR UPDATE TO authenticated
USING (rater_user_id = (SELECT auth.uid()))
WITH CHECK (
    rater_user_id = (SELECT auth.uid())
    AND (
        (
            player_id IS NULL
            AND coach_id = (SELECT public.current_coach_id())
            AND EXISTS (
                SELECT 1
                FROM public.golf_coachhelm_chat_messages AS m
                INNER JOIN public.golf_coachhelm_chat_conversations AS c
                    ON m.conversation_id = c.id
                WHERE
                    m.id = golf_coachhelm_chat_feedback.message_id
                    AND m.conversation_id = golf_coachhelm_chat_feedback.conversation_id
                    AND m.role = 'assistant'
                    AND c.coach_id = (SELECT public.current_coach_id())
            )
        )
        OR (
            coach_id IS NULL
            AND player_id = (SELECT public.current_player_id())
            AND (
                conversation_id IS NULL
                OR EXISTS (
                    SELECT 1
                    FROM public.golf_coachhelm_chat_conversations AS c
                    WHERE
                        c.id = golf_coachhelm_chat_feedback.conversation_id
                        AND c.coach_id IS NULL
                        AND c.player_id = (SELECT public.current_player_id())
                )
            )
        )
    )
);

DROP POLICY IF EXISTS golf_coachhelm_chat_feedback_delete
ON public.golf_coachhelm_chat_feedback;
CREATE POLICY golf_coachhelm_chat_feedback_delete
ON public.golf_coachhelm_chat_feedback
FOR DELETE TO authenticated
USING (rater_user_id = (SELECT auth.uid()));

REVOKE ALL ON public.golf_coachhelm_chat_feedback FROM anon;
REVOKE TRUNCATE,
REFERENCES,
TRIGGER ON public.golf_coachhelm_chat_feedback FROM authenticated;
GRANT SELECT,
INSERT,
UPDATE,
DELETE ON public.golf_coachhelm_chat_feedback TO authenticated;
