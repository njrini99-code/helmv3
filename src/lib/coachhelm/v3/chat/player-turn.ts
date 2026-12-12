import 'server-only';
import { after, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';
import { checkRateLimit, RATE_LIMITS } from '@/lib/auth/rate-limit';
import { isCoachHelmEnabledForPlayer } from '@/lib/coachhelm/core/gate';
import { createAdminClient } from '@/lib/supabase/admin';
import { logServerError } from '@/lib/server-error-logger';
import { CoachContextError } from './context';
import { turnContext } from './context/screen-context';
import { anthropicModelClient, chatFeatures, PLAYER_MAX_STEPS, profileFor, promptTokens, turnCostUsd } from './engine/model';
import { estimateCostUsd } from '@/lib/coachhelm/v3/llm/types';
import { CHAT_STREAM_CONTENT_TYPE, encodeChatEvent, type ChatEvent } from './engine/protocol';
import { chatTurnResponse, type TurnSummary } from './engine/turn';
import type { PlayerChatContext, ScreenLoaders } from './engine/tool';
import { groundingCheck } from './grounding';
import { instructionBlocks } from './instructions';
import { buildChatLlmCallRow, ledgerMeasure } from '@/lib/coachhelm/v3/llm/chat-call-row';
import { PLAYER_CHAT_TASK } from '@/lib/coachhelm/v3/llm/types';
import { writeChatLedgerRow } from './ledger';
import { reservePlayerAllowance, settlePlayerSpend } from './player-allowance';
import { resolvePlayerChatContext } from './player-context';
import { toolsFor } from './registry';
import { describeTurnError } from './turn-error';

/** The ledger's refusal of a player's row has been logged by this process. */
let ledgerFaultSaid = false;
/** For tests: forget that the ledger fault was logged. */
export const resetPlayerLedgerFault = (): void => {
  ledgerFaultSaid = false;
};

/**
 * A player's turn, on the same runner as a coach's (the role comes from the session, never the request). Reads only:
 * the registry gives a player no task, and the runner is given no ledger, so a task call could not be planned even if
 * one were offered. The week's allowance is claimed before the model runs (a week with too little left answers "out"
 * and calls nothing) and settled for the real cost when the turn ends.
 *
 * Nothing is stored: `store` is null, so each question is answered on its own and the browser's copy of the thread is
 * never replayed to the model. (Migration 20261101090200 is applied; the player-conversation table exists, but Ask does
 * not write to it yet.)
 */
export async function runPlayerTurn(
  sb: SupabaseClient<Database>,
  body: { text: string; clientTurnId: string; screen?: unknown },
  signal: AbortSignal,
  loadersFor: (who: PlayerChatContext) => ScreenLoaders,
): Promise<Response> {
  let ctx: PlayerChatContext;
  try {
    ctx = await resolvePlayerChatContext(sb);
  } catch (err) {
    const status = err instanceof CoachContextError ? err.status : 500;
    return NextResponse.json({ error: 'Ask could not load.', ...(status === 401 ? { kind: 'signed_out' } : status === 403 || status === 404 ? { kind: 'off' } : {}) }, { status });
  }
  // CoachHelm switched off for the player or their team answers nothing here, as for a coach. The gate fails closed on a lookup error.
  const helmGate = await isCoachHelmEnabledForPlayer(ctx.player_id);
  if (!helmGate.effectivelyEnabled) return NextResponse.json({ error: 'CoachHelm is off for your team.', kind: 'off' }, { status: 403 });
  const profile = profileFor('player');
  // The rate limit first, so a request it turns away claims nothing. Then the turn's estimate is claimed from the week's allowance BEFORE the
  // model runs, so two turns that start together cannot both spend the same last dollars; it is settled for the real cost when the turn ends.
  const rl = await checkRateLimit(`coachhelm:chat:player:${ctx.player_id}`, RATE_LIMITS.COACHHELM_CHAT);
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests. Please slow down.', kind: 'rate' }, { status: 429 });
  const claim = await reservePlayerAllowance({ playerId: ctx.player_id, teamId: ctx.team_id, zone: ctx.timezone, usd: estimateCostUsd(profile.ledgerId, 12000, 2500) });
  if (!claim) return NextResponse.json({ error: 'Ask is off for your team.', kind: 'off' }, { status: 403 });
  if (claim.busy) return NextResponse.json({ error: 'Ask is busy. Try again in a moment.', kind: 'rate' }, { status: 429 });
  const conversationId = `player-${ctx.player_id}`;
  // The verdict, not the meter: a claim that took the week's last dollars reads `out` and still runs (and is settled).
  if (!claim.allowed) {
    const events: ChatEvent[] = [
      { type: 'message_start', conversation_id: conversationId, message_id: crypto.randomUUID(), resumed: false, started_at: new Date().toISOString() },
      { type: 'part', part: { type: 'data-allowance', id: 'allowance', data: { state: 'out' } } },
      { type: 'done', status: 'complete' },
    ];
    return new Response(events.map(encodeChatEvent).join(''), { headers: { 'content-type': CHAT_STREAM_CONTENT_TYPE } });
  }

  // The claim is settled exactly once, whichever way the request ends (an answer, a stop, a crash, a fault before the stream).
  let settled = false;
  const settleOnce = async (usd: number): Promise<void> => {
    if (settled) return;
    settled = true;
    await settlePlayerSpend({ playerId: ctx.player_id, teamId: ctx.team_id, week: claim.week, reserved_micros: claim.reserved_micros, usd }).catch(() => undefined);
  };
  try {
    return await startPlayerTurn();
  } catch (err) {
    // Anything that throws between the claim and the stream: nothing ran, so the whole claim goes back.
    await settleOnce(0);
    await logServerError(`player ask: the turn could not start: ${err instanceof Error ? err.message : 'unknown'}`, { action: 'coachhelm.ask.player.start' });
    return NextResponse.json({ error: 'Ask could not load.' }, { status: 500 });
  }

  async function startPlayerTurn(): Promise<Response> {
    // The player's read-only Ask runs on its own model profile.
    const blocks = instructionBlocks('player', ctx);
    // Today's date and the screen the player is on: a system message after their own, never in the prompt.
    const context = await turnContext(sb, ctx, body.screen ?? null);
    const onFinished = (summary: TurnSummary) => {
      // The allowance and the ledger row run after the response is sent: the player was not waiting on a counter.
      const bookkeeping = async () => {
        const usd = summary.usage.calls.length === 0 ? 0 : turnCostUsd(summary.usage);
        // A turn that never reached the model gives its whole claim back.
        await settleOnce(usd);
        if (summary.usage.calls.length === 0) return;
        try {
          // The same row a coach's turn writes, with the player in place of the coach. A player's turn has no stored conversation,
          // so the row is keyed by the turn's own id (opaque, minted by the browser).
          const row = buildChatLlmCallRow({
            coachId: null,
            playerId: ctx.player_id,
            conversationId: body.clientTurnId,
            modelId: profile.ledgerId,
            promptTokens: promptTokens(summary.usage),
            completionTokens: summary.usage.output,
            costUsd: usd,
            grounded: summary.grounded,
            unmatchedTokens: summary.unmatched,
            featuresDropped: summary.featuresDropped,
            // A player's turn is stored nowhere else, so the ledger row is its only measurement (once the held migration is applied).
            measure: ledgerMeasure(summary, 'player'),
          });
          // Under the player's own task key where the database takes it; as `coach_chat`, as it always was, where it does not yet.
          await writeChatLedgerRow(createAdminClient(), row, PLAYER_CHAT_TASK, 'coach_chat');
        } catch (err) {
          // Said once per process: a ledger that refuses the row refuses every row, and one line is enough to act on.
          if (!ledgerFaultSaid) {
            ledgerFaultSaid = true;
            void logServerError(`player ask: llm ledger failed: ${err instanceof Error ? err.message : 'unknown'}`, { action: 'coachhelm.ask.player' }, 'warning');
          }
        }
      };
      try {
        after(bookkeeping);
      } catch {
        void bookkeeping();
      }
    };

    return chatTurnResponse(
      {
        model: anthropicModelClient,
        tools: toolsFor('player', ctx),
        system: { stable: blocks.policy, team: blocks.team },
        toolContext: { sb, who: ctx, conversationId, surface: 'player', loaders: loadersFor(ctx) },
        tasks: null,
        maxSteps: PLAYER_MAX_STEPS,
        profile,
        features: chatFeatures('player'),
        turnNote: context.line,
        screen: context.screen?.place ? { screen: context.screen.screen, label: context.screen.place.name } : null,
        requestSignal: signal,
        store: null,
        clientTurnId: body.clientTurnId,
        describeError: describeTurnError,
        checkGrounding: groundingCheck,
        onFinished,
      },
      { kind: 'message', text: body.text },
    );
  }
}
