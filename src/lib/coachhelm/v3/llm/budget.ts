/**
 * v3 LLM budget gate (W30).
 *
 * Single source of truth for "should we make the LLM call or fall back
 * to template?". Reads/upserts `golf_coachhelm_llm_budget` for the
 * (coach_id, today) row, comparing `spent_usd` to either that row's
 * `budget_usd` or the coach's own `golf_coachhelm_settings
 * .llm_budget_usd_per_day`. Both the cap and the setting are per-coach;
 * `golf_team_coachhelm_settings` is the team-level kill switch and carries
 * no budget.
 *
 * Both functions take an admin Supabase client — these run server-side
 * inside compose() and bypass RLS for the upsert.
 *
 * `checkBudget` is a plain SELECT, so two concurrent billable calls can both read the pre-spend `spent_usd` and both pass. The chat route does
 * not use it for that reason: it uses `reserveBudget` (spend is claimed BEFORE the model runs, by a compare-and-swap on the day's row, so the
 * second of two concurrent turns sees the first's claim) and `settleSpend` (the claim is replaced by what the turn really cost). The claim is
 * ONE statement in the database when the two functions of migration 20261202150000 exist (`golf_coachhelm_reserve_budget` and
 * `golf_coachhelm_adjust_budget`: `UPDATE ... WHERE spent_usd + estimate <= budget_usd`, on exact numeric, no retry loop). Until they do (PostgREST
 * PGRST202 or Postgres 42883, re-checked about once a minute) the same claim is a compare-and-swap on the day's row, `UPDATE ... WHERE spent_usd =
 * <the value just read>`, and a lost race re-reads and tries again. `recordSpend` goes the same way. `compose.ts` still calls `checkBudget` and
 * `recordSpend` and keeps working unchanged.
 *
 * Failing open is for a real outage only (the database cannot be reached or answers with a fault): the turn then runs unreserved and the fault
 * is logged, at most once a minute. A reservation that keeps losing to concurrent turns is not an outage: the turn is refused as busy.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';
import type { CHAT_SUGGESTIONS_TASK, ComposeTask } from './types';
import { logServerError, logServerEvent } from '@/lib/server-error-logger';

type Sb = SupabaseClient<Database>;

/**
 * Where the day's budget came from.
 *
 * These are kept apart because they lead an operator to different actions, and
 * collapsing them is what shipped a $0 to eight of thirteen production teams
 * with no signal anywhere. `disabled` is a decision someone made; `default` is
 * a decision nobody has made yet; `unresolved` means we could not find out.
 * Only the first is a reason to leave CoachHelm switched off.
 */
export type BudgetSource =
  /**
   * This coach's own settings row carries a budget. Named for the coach, not
   * the team, because `golf_coachhelm_settings` is UNIQUE on `coach_id` — the
   * old `team_configured` spelling is what led the resolver to read the whole
   * team's rows and take their maximum.
   */
  | 'coach_configured'
  /** No settings row, or its budget is null — nobody has configured it. */
  | 'platform_default'
  /** A coach configured 0 on purpose. Distinct from "nobody configured it". */
  | 'disabled'
  /** Coach has no team, or the settings read failed. Fails closed, loudly. */
  | 'unresolved';

/**
 * The platform's daily per-coach budget when a team has not set one.
 *
 * Measured: a CoachHelm chat turn on Sonnet 5 with tool calls costs ~$0.045,
 * so this is roughly 65 questions a day before a coach is asked to wait. It is
 * deliberately a real number rather than 0 — an unconfigured team should get a
 * working product with a ceiling, not a broken one.
 */
export const PLATFORM_DEFAULT_DAILY_BUDGET_USD = Number(
  process.env.COACHHELM_DEFAULT_DAILY_BUDGET_USD ?? 3,
);

/**
 * Coaches already logged for in this warm instance, so an unconfigured budget
 * is reported ONCE rather than on every render.
 *
 * Severity moved from 'warning' to 'info' at the same time, and both halves
 * matter. The state this describes is not a failure: nobody set a budget, the
 * platform default applied, CoachHelm ran. But it fired from
 * `/golf/dashboard/rounds/[id]`, so a single coach opening a handful of rounds
 * produced a burst of warning-tier incidents — and the incident feed's default
 * view excludes only 'info', which put "working as designed" in the same list
 * an operator scans for regressions.
 *
 * Findability is the reason the line exists at all, so it is kept, not
 * dropped: one 'info' row per coach still answers "why is this coach on $3?".
 * This is the same one-shot idiom `warnMissingAccessCodeOnce` uses in
 * `lib/golf/signup-gate.ts`, widened to per-coach because the answer differs
 * per coach.
 *
 * Bounded so a long-lived instance cannot accumulate ids without limit; on
 * overflow the set resets and at worst one extra 'info' row is emitted.
 */
const LOGGED_UNCONFIGURED_BUDGET_COACHES = new Set<string>();
const LOGGED_UNCONFIGURED_BUDGET_CAP = 500;

/**
 * Once per coach per DAY (audit 2026-12-02, finding 9: it was logged on every turn). Two things make that hold across instances: the key
 * carries the date, and the line is only reached where a day's row is being seeded (`recordSpend` and `settleSpend` no longer resolve the
 * default when the day's row exists), so a second instance finds the row and says nothing.
 */
async function noteUnconfiguredBudgetOnce(coach_id: string): Promise<void> {
  const key = `${coach_id}:${todayUtcDate()}`;
  if (LOGGED_UNCONFIGURED_BUDGET_COACHES.has(key)) return;
  if (LOGGED_UNCONFIGURED_BUDGET_COACHES.size >= LOGGED_UNCONFIGURED_BUDGET_CAP) {
    LOGGED_UNCONFIGURED_BUDGET_COACHES.clear();
  }
  LOGGED_UNCONFIGURED_BUDGET_COACHES.add(key);
  await logServerEvent(
    `budget: coach_id=${coach_id} has no configured daily budget; using the platform default of $${PLATFORM_DEFAULT_DAILY_BUDGET_USD}`,
    {
      action: 'v3.llm.budget.platform_default',
      feature: 'coachhelm_ai_engine',
      // Nobody has made a decision here — the platform default applied and
      // CoachHelm ran. Findable in admin_events, but not a Sentry issue: see
      // this function's own header for the production burst this caused
      // when it paged.
      skipSentry: true,
    },
    'info',
  ).catch(() => {});
}

export interface BudgetCheckResult {
  allowed: boolean;
  remaining_usd: number;
  budget_usd: number;
  spent_usd: number;
  /** Where `budget_usd` came from — see {@link BudgetSource}. */
  source: BudgetSource;
  /** When falling back, this is the human-readable reason. */
  fallback_reason?: string;
}

interface ResolvedBudget {
  budget_usd: number;
  source: BudgetSource;
}

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Return whether one more call is allowed for this (coach, today),
 * given the call's estimated cost in USD.
 *
 * Lazily seeds the per-day row using the coach's team default the
 * first time they spend on a given day.
 */
export async function checkBudget(
  supabase: Sb,
  coach_id: string,
  estimated_cost_usd: number,
): Promise<BudgetCheckResult> {
  const date = todayUtcDate();

  const { data: existing } = await supabase
    .from('golf_coachhelm_llm_budget')
    .select('spent_usd, budget_usd')
    .eq('coach_id', coach_id)
    .eq('date', date)
    .maybeSingle();

  let budget_usd: number;
  let spent_usd: number;
  let source: BudgetSource;
  if (existing) {
    budget_usd = Number(existing.budget_usd);
    spent_usd = Number(existing.spent_usd);
    // The day's row already fixed a number; where it originally came from is
    // recorded on the row that seeded it, not re-derived here.
    source = 'coach_configured';
  } else {
    const resolved = await resolveDefaultBudgetForCoach(supabase, coach_id);
    budget_usd = resolved.budget_usd;
    source = resolved.source;
    spent_usd = 0;
  }

  const remaining = Math.max(0, budget_usd - spent_usd);
  const allowed = budget_usd > 0 && remaining >= estimated_cost_usd;

  return {
    allowed,
    remaining_usd: remaining,
    budget_usd,
    spent_usd,
    source,
    // Three different sentences, because they need three different responses:
    // top up tomorrow, ask an admin to switch it on, or fix the account.
    fallback_reason: allowed
      ? undefined
      : source === 'unresolved'
        ? 'budget_unresolved'
        : budget_usd === 0
          ? 'budget_disabled'
          : 'budget_exhausted',
  };
}

type SpendTask = ComposeTask | typeof CHAT_SUGGESTIONS_TASK;

/** Dollars at the precision the column is read back at, so a value written and then compared in a CAS is the same number. */
const usd6 = (n: number): number => Math.round(n * 1_000_000) / 1_000_000;

/** Tries a compare-and-swap makes before it gives up. Contention here is two or three turns of one coach at once, so a handful is plenty. */
const CAS_ATTEMPTS = 6;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const RPC_RESERVE = 'golf_coachhelm_reserve_budget';
const RPC_ADJUST = 'golf_coachhelm_adjust_budget';
/** How long the app goes on with its compare-and-swap after finding the functions missing, before it looks for them again. */
const RPC_RECHECK_MS = 60_000;
let rpcMissingAt = 0;
/** For tests: forget that the functions were found missing, and what was logged. */
export function resetBudgetRpcState(): void {
  rpcMissingAt = 0;
  lastOutageLogAt.clear();
}
const rpcUsable = (): boolean => Date.now() - rpcMissingAt >= RPC_RECHECK_MS;

interface PgError {
  code?: string;
  message: string;
}
type RpcClient = { rpc?: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: PgError | null }> };
const isMissingRpc = (error: PgError): boolean => error.code === 'PGRST202' || error.code === '42883';

/** Call a budget function. `null`: it does not exist in this database (yet), so the caller uses its compare-and-swap. Any other error is thrown. */
async function callRpc(supabase: Sb, fn: string, args: Record<string, unknown>): Promise<{ data: unknown } | null> {
  const rpc = (supabase as unknown as RpcClient).rpc;
  if (typeof rpc !== 'function') return null;
  const { data, error } = await rpc.call(supabase, fn, args);
  if (!error) return { data };
  if (isMissingRpc(error)) {
    rpcMissingAt = Date.now();
    return null;
  }
  throw new Error(error.message);
}

const lastOutageLogAt = new Map<string, number>();
const OUTAGE_LOG_EVERY_MS = 60_000;
/** A fault in the budget's bookkeeping, logged at most once a minute per kind: an outage affects every turn, and one line is enough to act on. */
async function logOutageOnce(kind: string, message: string, extra: Record<string, unknown>): Promise<void> {
  const now = Date.now();
  if (now - (lastOutageLogAt.get(kind) ?? 0) < OUTAGE_LOG_EVERY_MS) return;
  lastOutageLogAt.set(kind, now);
  await logServerError(message, { action: kind, feature: 'coachhelm_ai_engine', extra }, 'warning');
}

interface DayRow {
  spent_usd: number;
  budget_usd: number;
  task_class_usage: Record<string, number>;
}

async function readDayRow(supabase: Sb, coach_id: string, date: string): Promise<{ row: DayRow | null; error: string | null }> {
  const { data, error } = await supabase.from('golf_coachhelm_llm_budget').select('spent_usd, budget_usd, task_class_usage').eq('coach_id', coach_id).eq('date', date).maybeSingle();
  if (error) return { row: null, error: error.message };
  if (!data) return { row: null, error: null };
  return { row: { spent_usd: Number(data.spent_usd), budget_usd: Number(data.budget_usd), task_class_usage: (data.task_class_usage as Record<string, number> | null) ?? {} }, error: null };
}

/**
 * Write `next` over a day's row only if `spent_usd` is still what was read. True when this write landed; false when another turn got in
 * first (the caller re-reads and decides again). An error is thrown: the caller says what it means for it.
 */
async function swapDayRow(supabase: Sb, args: { coach_id: string; date: string; seen: number; next_spent: number; usage: Record<string, number> }): Promise<boolean> {
  const { data, error } = await supabase
    .from('golf_coachhelm_llm_budget')
    .update({ spent_usd: args.next_spent, task_class_usage: args.usage, updated_at: new Date().toISOString() })
    .eq('coach_id', args.coach_id)
    .eq('date', args.date)
    .eq('spent_usd', args.seen)
    .select('spent_usd');
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

/** The first row of a day, with `spent_usd` already holding the first claim. False where a concurrent request seeded the day first. */
async function seedDayRow(supabase: Sb, args: { coach_id: string; date: string; budget_usd: number; spent_usd: number; usage: Record<string, number> }): Promise<boolean> {
  const { error } = await supabase.from('golf_coachhelm_llm_budget').insert({ coach_id: args.coach_id, date: args.date, spent_usd: args.spent_usd, budget_usd: args.budget_usd, task_class_usage: args.usage });
  if (!error) return true;
  if (error.code === '23505') return false;
  throw new Error(error.message);
}

export interface BudgetReservation extends BudgetCheckResult {
  /** What was claimed against the day's budget before the model ran. Zero when nothing was (a refusal, or the budget could not be written). Hand it back to `settleSpend`. */
  reserved_usd: number;
  /** The UTC day the claim was made on. A turn that crosses midnight settles against this day, not the next. */
  date: string;
}

const verdictFor = (args: { spent_usd: number; budget_usd: number; source: BudgetSource; allowed: boolean }): BudgetCheckResult => ({
  allowed: args.allowed,
  remaining_usd: Math.max(0, args.budget_usd - args.spent_usd),
  budget_usd: args.budget_usd,
  spent_usd: args.spent_usd,
  source: args.source,
  fallback_reason: args.allowed ? undefined : args.source === 'unresolved' ? 'budget_unresolved' : args.budget_usd === 0 ? 'budget_disabled' : 'budget_exhausted',
});

interface ReserveRow {
  outcome: string;
  spent: number | string;
  budget: number | string;
}

/** The claim as one statement in the database. `null`: the function is not there, so the caller falls back to its compare-and-swap. */
async function reserveViaRpc(supabase: Sb, coach_id: string, date: string, estimate: number): Promise<BudgetReservation | null> {
  const claim = async (budgetIfNew: number | null): Promise<ReserveRow | null> => {
    const res = await callRpc(supabase, RPC_RESERVE, { p_coach_id: coach_id, p_date: date, p_estimate: estimate, p_budget_if_new: budgetIfNew });
    if (!res) return null;
    const row = (Array.isArray(res.data) ? res.data[0] : res.data) as ReserveRow | undefined;
    if (!row || typeof row.outcome !== 'string') throw new Error('the budget function answered with no row');
    return row;
  };
  let row = await claim(null);
  if (!row) return null;
  let source: BudgetSource = 'coach_configured';
  if (row.outcome === 'missing') {
    // The day's first claim: seed its row with the coach's own budget, or the platform default (the only place the default is resolved).
    const resolved = await resolveDefaultBudgetForCoach(supabase, coach_id);
    if (!(resolved.budget_usd > 0)) return { ...verdictFor({ spent_usd: 0, budget_usd: 0, source: resolved.source, allowed: false }), reserved_usd: 0, date };
    row = await claim(resolved.budget_usd);
    if (!row) return null;
    if (row.outcome === 'missing') throw new Error('the day\'s row was not there after it was seeded');
    source = resolved.source;
  }
  const spent_usd = Number(row.spent);
  const budget_usd = Number(row.budget);
  if (row.outcome === 'claimed') return { ...verdictFor({ spent_usd, budget_usd, source, allowed: true }), reserved_usd: estimate, date };
  return { ...verdictFor({ spent_usd, budget_usd, source: budget_usd === 0 ? 'disabled' : source, allowed: false }), reserved_usd: 0, date };
}

/** The same claim as a compare-and-swap on the day's row, for a database without the function. `null`: the swap kept losing. */
async function reserveViaCas(supabase: Sb, coach_id: string, date: string, estimate: number): Promise<BudgetReservation | null> {
  for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await pause(20 * attempt + Math.floor(Math.random() * 30));
    const { row, error } = await readDayRow(supabase, coach_id, date);
    if (error) throw new Error(error);

    let budget_usd: number;
    let spent_usd: number;
    let source: BudgetSource;
    if (row) {
      budget_usd = row.budget_usd;
      spent_usd = row.spent_usd;
      source = 'coach_configured';
    } else {
      const resolved = await resolveDefaultBudgetForCoach(supabase, coach_id);
      budget_usd = resolved.budget_usd;
      source = resolved.source;
      spent_usd = 0;
    }
    const remaining = Math.max(0, budget_usd - spent_usd);
    const allowed = budget_usd > 0 && remaining >= estimate;
    const verdict = verdictFor({ spent_usd, budget_usd, source, allowed });
    if (!allowed) return { ...verdict, reserved_usd: 0, date };

    const claimed = row
      ? await swapDayRow(supabase, { coach_id, date, seen: row.spent_usd, next_spent: usd6(row.spent_usd + estimate), usage: row.task_class_usage })
      : await seedDayRow(supabase, { coach_id, date, budget_usd, spent_usd: estimate, usage: {} });
    if (claimed) return { ...verdict, remaining_usd: Math.max(0, remaining - estimate), spent_usd: usd6(spent_usd + estimate), reserved_usd: estimate, date };
  }
  return null;
}

/**
 * Claim `estimated_cost_usd` of today's budget BEFORE the model runs, or say why not. The check and the claim are one atomic step in the
 * database, so two turns that start together cannot both pass on the same remaining dollars (audit 2026-12-02, finding 10). Settle the claim
 * with `settleSpend` when the turn is over, whatever it cost: a turn that never reached the model settles at zero and gives the claim back.
 *
 * A reservation that keeps losing to concurrent turns (only the compare-and-swap path can) is refused as `budget_busy`: the coach is asked to
 * try again, and the cap is not skipped. Only a real outage (the budget row cannot be read or written) lets the turn run unreserved: that is
 * logged (at most once a minute), and `settleSpend` then adds the turn's real cost, so the day's total still counts it.
 */
export async function reserveBudget(supabase: Sb, coach_id: string, estimated_cost_usd: number): Promise<BudgetReservation> {
  const date = todayUtcDate();
  const estimate = usd6(estimated_cost_usd);
  try {
    if (rpcUsable()) {
      const viaRpc = await reserveViaRpc(supabase, coach_id, date, estimate);
      if (viaRpc) return viaRpc;
    }
    const viaCas = await reserveViaCas(supabase, coach_id, date, estimate);
    if (viaCas) return viaCas;
    await logOutageOnce('v3.llm.reserve.contention', 'budget: a reservation kept losing to concurrent turns; the turn was refused as busy', { coach_id, date });
    return { ...verdictFor({ spent_usd: 0, budget_usd: 0, source: 'coach_configured', allowed: false }), fallback_reason: 'budget_busy', reserved_usd: 0, date };
  } catch (err) {
    await logOutageOnce('v3.llm.reserve', `budget: a reservation could not be written; the turn was allowed unreserved: ${err instanceof Error ? err.message : 'unknown'}`, { coach_id, date });
    return { allowed: true, remaining_usd: 0, budget_usd: 0, spent_usd: 0, source: 'unresolved', reserved_usd: 0, date };
  }
}

/** The adjustment as one statement in the database. False: the function is not there, so the caller falls back. */
async function adjustViaRpc(supabase: Sb, args: { coach_id: string; task: SpendTask; delta_usd: number; task_usd: number; date: string }): Promise<boolean> {
  const call = (budgetIfNew: number | null) =>
    callRpc(supabase, RPC_ADJUST, { p_coach_id: args.coach_id, p_date: args.date, p_delta: usd6(args.delta_usd), p_task: args.task, p_task_usd: usd6(args.task_usd), p_budget_if_new: budgetIfNew });
  const first = await call(null);
  if (!first) return false;
  if (first.data === true) return true;
  // The day's first spend: its row is seeded with the default budget (the only place the default is resolved, and so logged).
  const { budget_usd } = await resolveDefaultBudgetForCoach(supabase, args.coach_id);
  const seeded = await call(budget_usd);
  if (!seeded) return false;
  if (seeded.data !== true) throw new Error('the budget function did not write the day\'s row');
  return true;
}

/**
 * Add `delta_usd` to today's spend and `task_usd` to the task's subtotal, in one statement in the database (a compare-and-swap where the
 * functions are missing). A day with no row yet is seeded. Fails open (logged): the answer the coach already has is never withheld for a counter.
 */
async function adjustSpend(supabase: Sb, args: { coach_id: string; task: SpendTask; delta_usd: number; task_usd: number; date?: string }): Promise<void> {
  const date = args.date ?? todayUtcDate();
  try {
    if (rpcUsable() && (await adjustViaRpc(supabase, { ...args, date }))) return;
    for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
      if (attempt > 0) await pause(20 * attempt + Math.floor(Math.random() * 30));
      const { row, error } = await readDayRow(supabase, args.coach_id, date);
      if (error) throw new Error(error);
      if (row) {
        const usage = { ...row.task_class_usage, [args.task]: usd6(Number(row.task_class_usage[args.task] ?? 0) + args.task_usd) };
        if (await swapDayRow(supabase, { coach_id: args.coach_id, date, seen: row.spent_usd, next_spent: Math.max(0, usd6(row.spent_usd + args.delta_usd)), usage })) return;
        continue;
      }
      // The day's first spend: its row is seeded with the default budget (the only place the default is resolved, and so logged).
      const { budget_usd } = await resolveDefaultBudgetForCoach(supabase, args.coach_id);
      if (await seedDayRow(supabase, { coach_id: args.coach_id, date, budget_usd, spent_usd: Math.max(0, usd6(args.delta_usd)), usage: { [args.task]: usd6(args.task_usd) } })) return;
    }
    throw new Error('the day\'s row kept changing under the write');
  } catch (err) {
    // Intentionally fail-open: a failed spend-record silently under-counts *this* coach's day, but blocking chat on a telemetry write would
    // be a worse failure than an uncapped day of usage. Log loudly instead so the miss shows up in the admin dashboard/Sentry.
    await logServerError(`recordSpend failed: ${err instanceof Error ? err.message : 'unknown'}`, {
      action: 'v3.llm.recordSpend',
      feature: 'coachhelm_ai_engine',
      extra: { coach_id: args.coach_id, date, cost_usd: args.task_usd },
    });
  }
}

/**
 * Record actual spend on (coach, today): `spent_usd` and the task's subtotal go up by `cost_usd`, atomically (a compare-and-swap, so a
 * concurrent turn's write is never overwritten). Caller is expected to call this only on completed billable calls.
 */
export async function recordSpend(supabase: Sb, args: { coach_id: string; task: SpendTask; cost_usd: number }): Promise<void> {
  await adjustSpend(supabase, { coach_id: args.coach_id, task: args.task, delta_usd: args.cost_usd, task_usd: args.cost_usd });
}

/**
 * Close a `reserveBudget` claim: the day's spend goes up by what the turn really cost and down by what was claimed for it, so a short answer
 * gives most of its claim back and a turn that failed before the model ran (`cost_usd` 0) gives all of it back.
 */
export async function settleSpend(supabase: Sb, args: { coach_id: string; task: SpendTask; reserved_usd: number; cost_usd: number; /** The reservation's day. */ date?: string }): Promise<void> {
  await adjustSpend(supabase, { coach_id: args.coach_id, task: args.task, delta_usd: args.cost_usd - usd6(args.reserved_usd), task_usd: args.cost_usd, date: args.date });
}

/**
 * Resolve the coach's team's daily LLM budget, and say where it came from.
 *
 * The old version returned a bare 0 for four different situations — no team,
 * failed read, no settings row, and a deliberate zero — which meant an
 * unconfigured team was indistinguishable from a switched-off one. In
 * production that was eight of thirteen teams: every coach on them would open
 * CoachHelm, ask a question, and be told analysis was unavailable, with
 * nothing anywhere saying the cause was a missing config row.
 *
 * So an unconfigured team now gets {@link PLATFORM_DEFAULT_DAILY_BUDGET_USD}
 * and a log line, and only the two states we genuinely cannot serve — a
 * deliberate zero and a failed lookup — return 0.
 */
async function resolveDefaultBudgetForCoach(
  supabase: Sb,
  coach_id: string,
): Promise<ResolvedBudget> {
  // coach -> team via golf_team_coach_staff (per coachhelm-v3 schema notes)
  const { data: staff } = await supabase
    .from('golf_team_coach_staff')
    .select('team_id')
    .eq('coach_id', coach_id)
    .limit(1)
    .maybeSingle();
  if (!staff) {
    // A coach on no team is an account-shaped problem, not a billing one.
    // Guessing a budget here would spend money on an unattributable request.
    await logServerError(
      `budget: coach_id=${coach_id} has no team staff row; cannot resolve a budget`,
      {
        action: 'v3.llm.budget.no_team',
        feature: 'coachhelm_ai_engine',
        // Account-shaped (a coach not yet assigned to a team), not a
        // billing or infra fault — findable in admin_events without paging
        // as a Sentry issue.
        skipSentry: true,
      },
      'warning',
    );
    return { budget_usd: 0, source: 'unresolved' };
  }

  // Read THIS coach's own settings row.
  //
  // The previous version read every settings row on the coach's team
  // (`.eq('team_id', ...)`) and took `Math.max` of them, on the belief that a
  // team could carry duplicate rows. It cannot: `golf_coachhelm_settings` is
  // UNIQUE on `coach_id` (golf_coachhelm_settings_coach_id_key) with a
  // nullable `team_id`, i.e. it is a PER-COACH table — as the schema notes
  // describe it, next to `golf_team_coachhelm_settings`, which is the
  // team-level kill switch and has no budget column at all. Two rows for one
  // team means two coaches, each with exactly one row.
  //
  // Reading by team therefore broke three things at once:
  //   1. It logged `v3.llm.budget.duplicate_settings` on every budget
  //      resolution for any team with two or more coaches — a warning about
  //      corruption that does not exist and cannot be repaired.
  //   2. `Math.max` leaked one coach's configured budget to a teammate who
  //      had deliberately left theirs unset, so a coach's ceiling moved when
  //      a colleague edited an unrelated setting.
  //   3. `Math.max` made a deliberate per-coach 0 unenforceable: switching
  //      one coach off did nothing while any teammate had a positive budget.
  //
  // Enforcement was always per-coach — `golf_coachhelm_llm_budget` is keyed
  // (coach_id, date), and PLATFORM_DEFAULT_DAILY_BUDGET_USD is documented as
  // a per-coach ceiling — so reading per-coach is what the rest of the gate
  // already assumed.
  const { data: settings, error: settingsError } = await supabase
    .from('golf_coachhelm_settings')
    .select('llm_budget_usd_per_day')
    .eq('coach_id', coach_id)
    .maybeSingle();

  if (settingsError) {
    // A failed read is NOT "this coach has no budget". Fail closed on spend —
    // that part is correct — but say so, rather than letting it look like a
    // deliberate zero.
    await logServerError(
      `budget: settings lookup failed for coach_id=${coach_id} — ${settingsError.message}`,
      { action: 'v3.llm.budget.settings', feature: 'coachhelm_ai_engine' },
      'warning',
    );
    return { budget_usd: 0, source: 'unresolved' };
  }

  const raw = settings?.llm_budget_usd_per_day;
  const budget_usd = raw === null || raw === undefined ? NaN : Number(raw);

  if (!Number.isFinite(budget_usd)) {
    // No row, or a row whose budget column is null. Nobody has set a budget
    // for this coach. That is not a decision to switch CoachHelm off — it is
    // the absence of a decision, and the product should work with a ceiling
    // until someone makes one.
    await noteUnconfiguredBudgetOnce(coach_id);
    return { budget_usd: PLATFORM_DEFAULT_DAILY_BUDGET_USD, source: 'platform_default' };
  }

  // An explicit 0 IS a decision — honour it, and label it as one so nobody
  // later mistakes it for a coach who was never set up.
  return { budget_usd, source: budget_usd === 0 ? 'disabled' : 'coach_configured' };
}
