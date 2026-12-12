/**
 * CoachHelm chat: verified answers, the questions coaches ask most with a saved, server-computed answer.
 *
 * Each entry of the catalogue is a question, the words that recognise it, and the ONE read that answers it: an existing
 * reader (the same one Ask uses, over the screen's own loader, for the same window), called with a fixed input. So a
 * verified figure is the figure the screen shows, every time (one number, one source); nothing here computes a figure of
 * its own, and `src/lib` still never imports `src/clubhouse` (the loaders come in on the tool context from the route).
 *
 * How it reaches the coach, without holding anything back:
 *   1. The route matches the coach's message against the catalogue (`matchVerified`, deterministic, no model call). Only a
 *      high-confidence match counts: the question's topic words, nobody named who should not be (or exactly one player
 *      for a player's entry), no other window, no comparison, not a request to write something, and one entry only.
 *   2. On a match, one sentence goes into the turn's own system message (`verifiedHint`), never the prompt: read the saved
 *      answer first. That message is stored with the turn like the date line it sits beside.
 *   3. The model calls `get_verified_answer` (a read like any other: a progress row, an evidence chip, citations) and
 *      answers, streaming, in its own words. The read's envelope carries `verified` (what was asked, what it is computed
 *      from, the window), which the thread draws as a small "Verified" mark on that answer.
 * Ask always runs and the answer is never withheld or rewritten (SDK rule 6). A question that does not match, or a model
 * that reads something else instead, is an ordinary turn with no mark.
 *
 * The catalogue was chosen from the production question log (aggregates only, 11 Dec 2026: 135 coach messages in 92
 * conversations from 8 coaches since 28 May; putting 35, "what to work on / weakness" 31, "who is struggling" 16,
 * schedule 13, recent rounds 11, approach and greens 9, driving 4, short game 2), with the eval's data questions
 * (`scripts/coachhelm/ask-eval.mjs`) as the second source for the rankings and the season figure. No entry compares a
 * team or player with a division, a level or high school.
 */
import { z } from 'zod';
import type { CoachChatContext } from './context';
import { isPlayerContext, type ChatTool, type ReadTool, type ToolContext, type ToolResult } from './engine/tool';
import type { ToolEnvelope } from './provenance';
import { failed } from './reader-kit';
import { getPlayerStats, getRounds, getSeason, getTeamStats } from './readers';
import { getSchedule } from './readers-direct';

/** What the thread shows beside a verified answer: the question it answers, what it is computed from, and the window. */
export interface VerifiedMark {
  id: VerifiedId;
  question: string;
  basis: string;
  window: string | null;
}

export const VERIFIED_IDS = [
  'team_putting',
  'team_weakness',
  'who_struggling',
  'who_playing_best',
  'team_scoring',
  'team_season_scoring',
  'team_approach',
  'team_greens',
  'team_driving',
  'team_fairways',
  'team_short_game',
  'schedule_next',
  'recent_rounds',
  'player_form',
  'player_putting',
] as const;
export type VerifiedId = (typeof VERIFIED_IDS)[number];

interface Entry {
  id: VerifiedId;
  /** The question as the mark names it. */
  question: string;
  /** Who it is about: the team, or exactly one player the question names. */
  about: 'team' | 'player';
  /** Every one of these must be in the question (lowercased, apostrophes straightened). */
  all: readonly RegExp[];
  /** None of these may be. */
  none?: readonly RegExp[];
  /** The window when the read does not name one. */
  window?: string;
  /** Which page the figures are computed from, for the mark. */
  basis: string;
  /** The read that answers it, and its fixed input. */
  read: { tool: ChatTool; input: (playerId: string | null) => Record<string, unknown> };
  /** Asks about what is coming, so a named day or week is its own window, not another one. */
  ahead?: boolean;
}

// The topic words. A specific topic beats the general questions ("who is struggling" is not "who is struggling with putting").
const PUTT = /putt/;
const APPROACH = /\b(?:approach|iron play|irons)\b/;
const GREENS = /\b(?:greens in reg(?:ulation)?|gir|hitting greens|hit greens|greens hit)\b/;
const TEE = /\b(?:driv(?:e|er|ing)|off the tee|tee shots?)\b/;
const FAIRWAYS = /\bfairways?\b/;
const SHORT = /\b(?:short game|around the greens?|chipping|chips?|scrambl\w*|up and downs?|up-and-downs?|sand saves?|bunker)\b/;
const AREA = new RegExp([PUTT, APPROACH, GREENS, TEE, FAIRWAYS, SHORT].map((r) => r.source).join('|'));
const TEAM = /\b(?:team|we|we're|our|us|guys|girls|squad)\b/;
const WHO = /\bwho(?:'s|se)?\b/;
const SCORING = /\b(?:scoring|scoring average|scoring avg|average score|averaging|stroke average)\b/;
const SEASON = /\b(?:season|this year)\b/;
const STATS_PAGE = 'Stats page';
const TEAM_STATS = 'Team Stats page';
const LAST10 = 'last 10 rounds';

const teamStats = (rank_by: string, putting = false) => ({ tool: getTeamStats as ChatTool, input: () => ({ window: 'last10', rank_by, putting }) });

const CATALOGUE: readonly Entry[] = [
  { id: 'team_putting', question: 'How is the team putting?', about: 'team', all: [PUTT, new RegExp(`${TEAM.source}|${WHO.source}`)], none: [APPROACH, GREENS, TEE, FAIRWAYS, SHORT], basis: TEAM_STATS, window: LAST10, read: teamStats('sg_putting', true) },
  {
    id: 'team_weakness',
    question: 'Where is the team losing strokes?',
    about: 'team',
    all: [TEAM, /\b(?:weak(?:ness|nesses|est)?|biggest (?:problem|issue|leak)|work on|improve|losing (?:the most )?(?:strokes|shots)|lose (?:the most )?(?:strokes|shots)|costing (?:us|the team)|focus on)\b/],
    none: [AREA, WHO],
    basis: TEAM_STATS,
    window: LAST10,
    read: teamStats('sg_total'),
  },
  { id: 'who_struggling', question: 'Who is struggling right now?', about: 'team', all: [WHO, /\b(?:struggl\w*|worst|cold|slump\w*|behind|needs? (?:help|work)|playing (?:poorly|badly|bad))\b/], none: [AREA], basis: TEAM_STATS, window: LAST10, read: teamStats('sg_total') },
  { id: 'who_playing_best', question: 'Who is playing best right now?', about: 'team', all: [WHO, /\b(?:best|hot(?:test)?|playing well|top|lowest|leading|in form)\b/], none: [AREA, SEASON], basis: TEAM_STATS, window: LAST10, read: teamStats('scoring_average') },
  { id: 'team_scoring', question: "What is the team's scoring average?", about: 'team', all: [TEAM, SCORING], none: [AREA, SEASON, WHO], basis: TEAM_STATS, window: LAST10, read: teamStats('scoring_average') },
  { id: 'team_season_scoring', question: "What is the team's scoring average this season?", about: 'team', all: [TEAM, SCORING, SEASON], none: [AREA, WHO], basis: 'Roster page', window: 'this season', read: { tool: getSeason as ChatTool, input: () => ({}) } },
  { id: 'team_approach', question: 'How is the team playing its approach shots?', about: 'team', all: [APPROACH, new RegExp(`${TEAM.source}|${WHO.source}`)], none: [PUTT, GREENS, TEE, FAIRWAYS, SHORT], basis: TEAM_STATS, window: LAST10, read: teamStats('sg_approach') },
  { id: 'team_greens', question: 'How is the team hitting greens?', about: 'team', all: [GREENS, new RegExp(`${TEAM.source}|${WHO.source}`)], none: [PUTT, APPROACH, TEE, FAIRWAYS, SHORT], basis: TEAM_STATS, window: LAST10, read: teamStats('gir_pct') },
  { id: 'team_driving', question: 'How is the team driving the ball?', about: 'team', all: [TEE, new RegExp(`${TEAM.source}|${WHO.source}`)], none: [PUTT, APPROACH, GREENS, FAIRWAYS, SHORT], basis: TEAM_STATS, window: LAST10, read: teamStats('sg_tee') },
  { id: 'team_fairways', question: 'How is the team hitting fairways?', about: 'team', all: [FAIRWAYS, new RegExp(`${TEAM.source}|${WHO.source}`)], none: [PUTT, APPROACH, GREENS, SHORT], basis: TEAM_STATS, window: LAST10, read: teamStats('driving_accuracy_pct') },
  { id: 'team_short_game', question: "How is the team's short game?", about: 'team', all: [SHORT, new RegExp(`${TEAM.source}|${WHO.source}`)], none: [PUTT, APPROACH, GREENS, TEE, FAIRWAYS], basis: TEAM_STATS, window: LAST10, read: teamStats('sg_around_green') },
  {
    id: 'schedule_next',
    question: 'What is coming up on the schedule?',
    about: 'team',
    all: [/\b(?:what(?:'s| is)? (?:next|coming up|on (?:the|our) (?:schedule|calendar))|coming up|upcoming|next (?:event|tournament|practice|qualifier|match)|(?:schedule|calendar) (?:this|for the|next) week|on deck)\b/],
    none: [AREA, /\b(?:last|past|ago|yesterday|travel|trip|hotel|flight|bus|class(?:es)?|attendance)\b/],
    basis: 'team calendar',
    window: 'the next 14 days',
    ahead: true,
    read: { tool: getSchedule as ChatTool, input: () => ({}) },
  },
  { id: 'recent_rounds', question: "What are the team's most recent rounds?", about: 'team', all: [/\b(?:recent|latest|last|newest) rounds?\b|\brounds? (?:lately|recently)\b|\bwho (?:played|has played|posted)\b/], none: [AREA, SCORING, /\bthree\b|\b\d+\b/], basis: 'Rounds page', window: 'the newest 10 rounds', read: { tool: getRounds as ChatTool, input: () => ({ list: 10 }) } },
  { id: 'player_form', question: 'How is this player playing?', about: 'player', all: [/\b(?:how(?:'s| is| has| are)|doing|playing|form|stats|statistics|numbers)\b/], none: [AREA, WHO, TEAM], basis: STATS_PAGE, window: LAST10, read: { tool: getPlayerStats as ChatTool, input: (id) => ({ player_ids: [id], window: 'last10' }) } },
  { id: 'player_putting', question: 'How is this player putting?', about: 'player', all: [PUTT], none: [APPROACH, GREENS, TEE, FAIRWAYS, SHORT, WHO, TEAM], basis: STATS_PAGE, window: LAST10, read: { tool: getPlayerStats as ChatTool, input: (id) => ({ player_ids: [id], window: 'last10', sections: ['putting'] }) } },
];

const BY_ID = new Map(CATALOGUE.map((e) => [e.id, e]));

/** Another window than a figure entry's own (the last 10 rounds, the season, the newest rounds). Not applied to what is coming up. */
const OTHER_WINDOW = /\b(?:since|last (?:\d+|one|two|three|four|five|six|seven|eight|nine|eleven|twelve|fifteen|twenty|thirty) (?:rounds?|days?|weeks?|months?)|this (?:week|month|fall|spring)|last (?:week|month|year|season|fall|spring)|in (?:january|february|march|april|may|june|july|august|september|october|november|december)|yesterday|today|tournament rounds?|qualifier rounds?|practice rounds?)\b/;

/** Every question not to match whatever its words: one that compares, or asks for something to be written or done. */
const NEVER: readonly RegExp[] = [
  // A comparison is a different question from a figure.
  /\b(?:compare[sd]?|comparison|vs\.?|versus|than|against|division|d1|d2|d3|naia|juco|high school|level)\b/,
  // A request to write, change or show something drawn.
  /^(?:please\s+)?(?:draft|write|send|message|text|email|tell|remind|announce|post|create|add|schedule|book|set|make|plan|build|log|record|save|note|chart|graph|plot|draw)\b/,
];

/** A window this question names that is the entry's own ("last 10 rounds" for a last-10 entry) is not "another window". */
const OWN_WINDOW = /\blast (?:10|ten) rounds\b/;

const normalise = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The roster players the question names, by full name, or by a first or last name of three letters or more, as whole words. */
export function playersNamed(question: string, roster: CoachChatContext['roster']): string[] {
  const q = normalise(question);
  const named = new Set<string>();
  for (const p of roster) {
    const full = normalise(p.name);
    const parts = full.split(' ').filter((w) => w.length >= 3);
    const words = [full, ...parts];
    if (words.some((w) => new RegExp(`(?:^|[^a-z])${escape(w)}(?:'s|s')?(?:$|[^a-z])`).test(q))) named.add(p.id);
  }
  return [...named];
}

export interface VerifiedMatch {
  id: VerifiedId;
  /** The one player the question names, for a player's entry. */
  playerId: string | null;
  question: string;
}

/**
 * The catalogue entry the coach's message asks, when exactly one matches with high confidence; null otherwise. Deterministic:
 * the same words and roster give the same answer.
 */
export function matchVerified(message: string, roster: CoachChatContext['roster']): VerifiedMatch | null {
  const q = normalise(message);
  if (!q || q.length > 240) return null;
  if (NEVER.some((re) => re.test(q))) return null;
  const otherWindow = OTHER_WINDOW.test(q.replace(OWN_WINDOW, ' '));
  const named = playersNamed(q, roster);
  const hits = CATALOGUE.filter((e) => {
    if (e.about === 'team' ? named.length > 0 : named.length !== 1) return false;
    if (otherWindow && !e.ahead) return false;
    return e.all.every((re) => re.test(q)) && !(e.none ?? []).some((re) => re.test(q));
  });
  if (hits.length !== 1) return null;
  const hit = hits[0]!;
  return { id: hit.id, playerId: hit.about === 'player' ? named[0]! : null, question: hit.question };
}

/** The sentence the turn's system message carries on a match: read the saved answer first. Ids only, never the coach's words. */
export function verifiedHint(match: VerifiedMatch): string {
  const input = match.playerId ? `id "${match.id}" and player_id "${match.playerId}"` : `id "${match.id}"`;
  return `This question has a verified answer. Call get_verified_answer with ${input} first and answer from its figures, saying what they cover.`;
}

/** The mark a stored envelope carries, when it carries a well-formed one; null otherwise. For the thread. */
export function verifiedMarkOf(envelope: unknown): VerifiedMark | null {
  const parsed = VerifiedMarkSchema.safeParse((envelope as { verified?: unknown } | null)?.verified);
  return parsed.success ? parsed.data : null;
}

export const VerifiedMarkSchema = z.object({ id: z.enum(VERIFIED_IDS), question: z.string().max(200), basis: z.string().max(80), window: z.string().max(80).nullable() });

/** The figures of a read, without any comparison with a division or a level (owner rule): team and Tour only. */
function withoutLevel(envelope: ToolResult): ToolResult {
  return { ...envelope, measurements: envelope.measurements.map((m) => (m.comparisons ? { ...m, comparisons: m.comparisons.filter((c) => c.kind !== 'level') } : m)) };
}

type VerifiedInput = { id: VerifiedId; player_id?: string };

/**
 * The read. A coach's only: a player's context is refused (a player's Ask has its own, smaller list and no verified answers).
 * The figures are the entry's read's own, unchanged; what it adds is the mark and one line telling the model what it holds.
 */
export const getVerifiedAnswer: ReadTool<VerifiedInput> = {
  kind: 'read',
  name: 'get_verified_answer',
  description: "A saved, server-computed answer to one of the questions coaches ask most, shown with a Verified mark: the same figures as the page it names. Call it first when the turn's note names one, with the id (and player_id) it gives.",
  input: z.object({ id: z.enum(VERIFIED_IDS), player_id: z.string().uuid().optional() }),
  progress: () => 'Reading the verified answer',
  step: { kind: 'read', doneLabel: () => 'Read the verified answer' },
  run: async (ctx: ToolContext, input: VerifiedInput): Promise<ToolResult> => {
    if (isPlayerContext(ctx.who)) return failed('a verified answer', 'Verified answers are for coaches.');
    const entry = BY_ID.get(input.id);
    if (!entry) return failed('a verified answer', 'There is no verified answer with that id.');
    if (entry.about === 'player' && !input.player_id) return failed('a verified answer', 'This verified answer needs the player_id the turn note gave.');
    const playerId = entry.about === 'player' ? (input.player_id ?? null) : null;
    const tool = entry.read.tool as ReadTool<unknown>;
    const parsed = tool.input.safeParse(entry.read.input(playerId));
    if (!parsed.success) return failed('a verified answer', 'The saved question could not be read.');
    const result = await tool.run(ctx, parsed.data);
    // A read that failed, or found nothing that is tracked, is passed on as it is: it is not a verified figure.
    if (result.coverage === 'unavailable' || result.coverage === 'not_tracked') return result;
    const window = result.window_label ?? entry.window ?? null;
    const mark: VerifiedMark = { id: entry.id, question: entry.question, basis: entry.basis, window };
    const head = `Verified answer to "${entry.question}": the figures the ${entry.basis} shows${window ? `, ${window}` : ''}. State them as given.`;
    const envelope: ToolResult & { verified: VerifiedMark } = { ...withoutLevel(result), verified: mark, ...(result.model_text ? { model_text: `${head}\n${result.model_text}` } : {}) };
    return envelope;
  },
};

/** The envelope field the thread reads, as stored: `ToolEnvelope.verified`. */
export type VerifiedEnvelope = ToolEnvelope & { verified?: VerifiedMark };

/** For the registry's own test: every entry's read is a coach read the registry offers too, so the figure is the one Ask reads. */
export const VERIFIED_READS: readonly string[] = [...new Set(CATALOGUE.map((e) => e.read.tool.name))];
