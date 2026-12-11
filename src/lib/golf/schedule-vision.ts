/**
 * Schedule Vision Extractor
 *
 * Server-only. Sends a photo/screenshot of a class schedule through the
 * Vercel AI Gateway to a Claude vision model and returns structured classes.
 *
 * Design notes:
 * - The model is instructed to normalize days/times itself (that is the whole
 *   point of using vision + an LLM instead of regex), but the mapper below
 *   re-validates every field defensively — a coach/player must never see a
 *   half-parsed row. Invalid times degrade to '' (the Confirm modal lets the
 *   player fill them in) rather than dropping the class.
 * - Output maps into the existing `ParsedClass` shape from
 *   `@/lib/utils/schedule-parser` so the ConfirmClassesModal → save →
 *   calendar-sync pipeline is reused unchanged.
 * - Model routed through the gateway like all other LLM calls in this repo
 *   (see src/lib/coachhelm/v3/llm/compose.ts). This call is player-initiated
 *   and returns structured data only, so it does not go through compose()'s
 *   coach-budget/citation pipeline.
 */
import 'server-only';
import { generateText, Output } from 'ai';
import { resolveModelProvider } from '@/lib/ai/model-provider';
import { z } from 'zod';
import { detectSemester, type ParsedClass } from '@/lib/utils/schedule-parser';
import { createAdminClient } from '@/lib/supabase/admin';
import { estimateCostUsd } from '@/lib/coachhelm/v3/llm/types';
import { logServerError } from '@/lib/server-error-logger';
import { classifyProviderFault } from '@/lib/admin/provider-fault';
import { recordAi } from '@/lib/observability/metrics';

/**
 * The model this runs on, and why it is not Opus.
 *
 * It WAS `anthropic/claude-opus-4.8`, and every schedule import failed —
 * verified against this account by sending a real Banner screenshot through the
 * real prompt:
 *
 *   GatewayInternalServerError: Free tier users do not have access to this
 *   model. Upgrade to paid credits …
 *
 * Both slug spellings (`opus-4.8` and `opus-4-8`) are refused. Nothing about
 * the image mattered — the call never reached a model. And because this file
 * passes a bare `'provider/model'` STRING, it always routes through the Vercel
 * AI Gateway; it never uses `ANTHROPIC_API_KEY` the way the chat route does, so
 * having that key set in production does not rescue it.
 *
 * The same image through the same prompt on Sonnet 5 returns all four classes
 * with correct times and rooms, so that is the default: a model the account can
 * actually call beats a better model it cannot. `SCHEDULE_VISION_MODEL` remains
 * the override for when Opus access exists.
 */
const SCHEDULE_VISION_MODEL =
  process.env.SCHEDULE_VISION_MODEL ?? 'anthropic/claude-sonnet-5';

/**
 * Last resort when the configured model cannot be reached at all.
 *
 * A tier/access/catalog error is not a bad screenshot, and a student who
 * uploaded a perfectly good schedule should not be told it is unreadable
 * because of a billing state. If the primary model is unreachable we retry once
 * on the one that is known to work here.
 */
const SCHEDULE_VISION_FALLBACK_MODEL = 'anthropic/claude-sonnet-5';

/**
 * Does this error mean "the model was unreachable", not "the image was bad"?
 *
 * Delegates to the shared provider-fault classifier rather than keeping a
 * fourth private regex for the same class of upstream failure — the three that
 * existed disagreed, which is how one exhausted account produced a different
 * message and a different severity on every surface it touched.
 *
 * A rate limit is excluded on purpose: the retry here is a retry on a DIFFERENT
 * model, which does nothing for throttling and only spends again.
 */
function isModelAccessError(error: unknown): boolean {
  const fault = classifyProviderFault(error);
  return fault !== null && fault.kind !== 'rate_limited';
}

/**
 * Second opinion on the days, and only the days.
 *
 * Measured on a real Banner "Schedule Details" screenshot, the same image
 * through the same prompt returned 4/4 correct day sets on one run and 2/4 on
 * the next — inventing a Wednesday and a Friday for two Tue/Thu classes. This
 * is not a prompt problem and it is not a resolution problem: slicing the page
 * into native-resolution columns scored 3/4 while REPORTING higher confidence,
 * and the page has no margin to trim. Some portals encode the meeting days
 * only as fill-state on seven tiny letter boxes, and that is genuinely at the
 * edge of what vision does reliably.
 *
 * The rule this product states is that a wrong day is worse than a blank, so
 * the fix is not to try harder — it is to stop presenting a coin flip as fact.
 * A focused second pass reads ONLY the day indicators; where the two readings
 * disagree, that class's days are cleared and named in a warning, and the
 * player picks them in the confirm step (which has day toggles). Where they
 * agree, the reading stands.
 *
 * Note this deliberately does NOT gate times, rooms or titles — those were
 * stable across every run, and re-reading them would spend tokens to confirm
 * something that was never in doubt.
 */
const DAY_VERIFY_PROMPT = `Look at this class schedule image and report ONLY the meeting days of each class. Ignore times, rooms, instructors and credits entirely.

Many portals print all seven day letters for every class ("S M T W T F S") and FILL or HIGHLIGHT only the meeting days. Report the filled/highlighted ones. Read the boxes — do not infer days from how long the class runs, and do not assume 75-minute classes are MWF or 105-minute classes are Tue/Thu.

If you cannot tell whether a box is filled, return an empty day list for that class rather than guessing.

List the classes in the order they appear, identified by course title.`;

/** Normalized key for matching a verification row to an extracted class. */
function classKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const meetingDaySchema = z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);

const dayVerifySchema = z.object({
  classes: z.array(
    z.object({
      course_name: z.string().describe('Course title as displayed, to match against the main read.'),
      days: z.array(meetingDaySchema).describe('Only days whose indicator is visibly filled/highlighted.'),
    }),
  ),
});

const extractedClassSchema = z.object({
  course_code: z
    .string()
    .describe('Department + number, e.g. "BIOL 1010" or "ECON 201-003". Empty string if not shown.'),
  course_name: z
    .string()
    .describe('Human course title, e.g. "Principles of Microeconomics". If only a code is shown, repeat the code here.'),
  section_kind: z
    .enum(['lecture', 'lab', 'recitation', 'seminar', 'studio', 'other', 'unknown'])
    .describe('Linked lab/recitation sections are SEPARATE entries from their lecture.'),
  days: z
    .array(meetingDaySchema)
    .describe('Normalized meeting days. Empty array for online/asynchronous/arranged ("ARR"/"TBA") classes.'),
  start_time: z
    .string()
    .describe('24-hour "HH:MM" (e.g. "09:05", "14:30"). Empty string if no meeting time.'),
  end_time: z.string().describe('24-hour "HH:MM". Empty string if no meeting time.'),
  location: z
    .string()
    .describe('Building + room as displayed, e.g. "Bryan Hall 213". Empty string if not shown or online.'),
  instructor: z.string().describe('Instructor name as displayed. Empty string if not shown.'),
  confidence: z
    .number()
    .describe('0-1. Lower it when the row was cropped, blurry, truncated, or you had to guess.'),
  note: z
    .string()
    .describe('Only for things the player must review: "time cropped in screenshot", "second half of semester only (Oct 14 - Dec 6)", etc. Usually empty.'),
});

const extractionSchema = z.object({
  is_class_schedule: z
    .boolean()
    .describe('False if the image is not a class schedule (degree audit, tuition bill, grade report, exam schedule, syllabus, random photo...).'),
  document_kind: z
    .string()
    .describe('What the image actually shows, e.g. "Workday weekly calendar", "Banner list view", "photo of printed schedule", "tuition statement".'),
  term: z
    .string()
    .describe('Term as displayed, e.g. "Fall 2026". Empty string if not visible.'),
  classes: z.array(extractedClassSchema),
  warnings: z
    .array(z.string())
    .describe('Screenshot-level problems: cropped columns, cut-off rows at top/bottom, glare over a region, duplicate rows from a scrolled capture that you de-duplicated.'),
  image_quality: z.enum(['good', 'fair', 'poor']),
});

export type ScheduleExtraction = z.infer<typeof extractionSchema>;

const EXTRACTION_PROMPT = `You are reading an image of a US college student's class schedule (screenshot of a student portal, a schedule-builder app, a calendar view, or a photo of a printed schedule). Extract every class meeting into the structured schema. Be exhaustive and exact — a student-athlete's coach will use this to know when the player is in class, so a wrong day or time is worse than a blank.

HOW TO READ THE LAYOUT
- List/table views (Workday, Banner/Self-Service, PeopleSoft, Jenzabar): one row per section. Columns vary; find the days/times/location columns by their content, not their position. Headers may be cropped out of the screenshot — infer columns from cell content.
- Weekly grid/calendar views (portal week view, Google/Apple Calendar, Coursicle, College Scheduler): days are columns, times are rows. The SAME course appears as multiple blocks — merge blocks of the same course into ONE entry whose days array lists every column it appears in. Course titles inside blocks are often truncated ("Intro to Psych..."); record what is visible without inventing the rest.
- Scrolled/multi-part captures may repeat rows — de-duplicate and add a warning.
- A photo of paper may be skewed or have glare; do your best and lower confidence where obscured.

DAY NOTATION (normalize ALL of these to the enum):
- M=Monday, T/Tu/TU=Tuesday, W=Wednesday, R/TH/Th/H=Thursday, F=Friday, S/SA/Sa=Saturday, U/SU/Su=Sunday
- Compound strings split per letter-group: MWF, MW, TR (=Tue+Thu), TTh/TTH/TuTh (=Tue+Thu), MTWRF, MoWeFr, "M W F", "Mon/Wed/Fri", "Tuesday/Thursday"
- CRITICAL: "R" and "H" mean THURSDAY. "TR" is Tuesday+Thursday, never Thursday alone or Tue+"R".
- DAY-PILL TRAP (Workday/Banner): many portals print a fixed strip of ALL SEVEN day labels ("Su Mo Tu We Th Fr Sa" or "M T W R F S U") for every class, with only the actual meeting days bolded/filled/highlighted. Read the highlighted state — never transcribe all seven letters as meeting days.
- NEVER INFER DAYS FROM CLASS LENGTH. A 75-minute block is not evidence of MWF and a 105-minute block is not evidence of TR; those patterns are conventions, not facts, and plenty of sections break them. Days come from the pills, the day column, or the calendar columns — from something you can actually see. This is not hypothetical: on a Banner schedule whose pills read S [M] T [W] T [F] S, guessing from duration returned Wed/Fri and dropped the Monday class, so a coach would have believed a player was free at 1pm Monday when she was in Marketing Management. If the highlighted state is genuinely unreadable, return the days you CAN see, add a warning naming that class, and set image_quality to "fair" or "poor" — a flagged gap is recoverable, a confident wrong day is not.
- "Days: TBA", "ARR", "Arranged", "Online", "Asynchronous", "ASYNC", "Web" → days: [] and empty times.

TIME NOTATION (normalize to 24-hour HH:MM):
- "9:05a - 9:55a", "09:05 AM", "2-3:15p", "1400-1515", "0800-0915", "8:00-8:50", legacy "905A"/"1215P" (A/P directly on the digits), separators "-", "–", "to"
- A range like "2:00-3:15" with no meridiem on a college schedule: 8-11 start = AM; 12-7 start = PM. A bare "12:00" with no marker: treat as noon, lower confidence, and add a note.
- Do NOT read credit hours ("3.000", "4 cr", variable "1.00-4.00" — which visually mimics a time range), CRNs (5-digit numbers), or section numbers as times.

WHAT COUNTS AS A CLASS
- Every meeting section is its own entry: a lecture and its linked lab/recitation/discussion are SEPARATE entries (they meet at different times), even when the portal groups them under one course.
- Include half-semester / A-B session classes; put the date range in note. Two sections of the same course with DIFFERENT date ranges are two entries — do not dedupe them.
- Cross-listed codes joined by a slash ("KIN 101 / PEDU 101") are ONE class — keep the first code, mention the other in note.
- Instructor "Staff" or "TBA" is valid data — record it as displayed.
- Truncated titles: transcribe exactly what is visible (a trailing "…" is fine) — never complete the name.
- Exclude: waitlisted-only rows marked as such, dropped/withdrawn rows, exam-schedule rows, final-exam-only blocks (Workday adds one per course near term end), office hours, and "busy"/blocked-time entries from schedule-builder apps (gray/hatched blocks like "Busy: Practice").

IF MULTIPLE IMAGES ARE PROVIDED: they are sequential slices of ONE tall scrolling capture, top to bottom, with slight overlap between consecutive slices. Treat them as a single document and de-duplicate rows that appear in the overlap.

IF THE IMAGE IS NOT A SCHEDULE: set is_class_schedule=false, say what it is in document_kind, and return zero classes. Do not force non-schedule content into the schema.`;

export interface ScheduleImageInput {
  base64: string;
  mediaType: string;
}

/**
 * Raw vision call. Throws on gateway/model errors (caller handles).
 *
 * `playerId` is only used for the spend ledger — the extraction itself does not
 * depend on who is asking.
 */
export async function extractScheduleFromImage(
  images: ScheduleImageInput[],
  playerId?: string | null,
): Promise<ScheduleExtraction> {
  // Direct Anthropic when ANTHROPIC_API_KEY is set, else the bare gateway
  // string this file has always passed. The comment on SCHEDULE_VISION_MODEL
  // above records what that string cost: every import failing on the gateway
  // account's free-tier rejection, which downgrading the model could not fix
  // because the call never reached one. `model` stays the gateway id for the
  // spend ledger and the fallback comparison below.
  const call = (model: string) =>
    generateText({
      model: resolveModelProvider(model),
      output: Output.object({ schema: extractionSchema }),
      messages: [
        {
          role: 'user',
          content: [
            ...images.map((img) => ({
              type: 'file' as const,
              data: img.base64,
              mediaType: img.mediaType,
            })),
            { type: 'text' as const, text: EXTRACTION_PROMPT },
          ],
        },
      ],
      // Sentry AI observability opt-in (Phase A finding: the integration
      // instruments nothing unless the CALL itself sets isEnabled — see
      // docs/observability/SENTRY_PHASE_A_FINDINGS.md §(a), which names this
      // exact call site as the strongest PII vector in the app: raw image
      // bytes of a student's class schedule can carry their full name,
      // university, course numbers/times, and section/CRN data. recordInputs/
      // recordOutputs:false is not optional here.
      experimental_telemetry: {
        isEnabled: true,
        functionId: 'golf.scheduleVision.extract',
        recordInputs: false,
        recordOutputs: false,
      },
    });

  const startedAt = Date.now();
  // The day-only second read needs nothing from the first (its answer is matched to the first's classes by name afterwards), so it
  // starts with it. Run one after the other, the two reads each took their own 4 to 10 seconds and a player waited for the sum;
  // now they wait for the slower of the two (Guilford, 8 Dec 2026: reading a schedule took 5 s typically and up to 20 s).
  // The primary starts first, so a transport that counts calls sees it as the first.
  const primary = (async () => call(SCHEDULE_VISION_MODEL))();
  const verification = readDayVerification(images, playerId ?? null);
  let res: Awaited<ReturnType<typeof call>>;
  try {
    res = await primary;
  } catch (error) {
    // Only retry when the model was unreachable. A schema or content failure is
    // a real failure and must surface — retrying it would just spend twice.
    if (!isModelAccessError(error) || SCHEDULE_VISION_MODEL === SCHEDULE_VISION_FALLBACK_MODEL) {
      recordAi({
        feature: 'golf_schedule_vision',
        action: 'golf.scheduleVision.extract',
        model: SCHEDULE_VISION_MODEL,
        outcome: 'failure',
        durationMs: Date.now() - startedAt,
        errorCode: classifyProviderFault(error)?.code,
        runtime: process.env.NEXT_RUNTIME ?? 'nodejs',
      });
      throw error;
    }
    await logServerError(
      `schedule-vision: ${SCHEDULE_VISION_MODEL} unreachable, retrying on ${SCHEDULE_VISION_FALLBACK_MODEL}`,
      { action: 'golf.scheduleVision.modelFallback' },
      'warning',
    );
    try {
      res = await call(SCHEDULE_VISION_FALLBACK_MODEL);
    } catch (fallbackError) {
      recordAi({
        feature: 'golf_schedule_vision',
        action: 'golf.scheduleVision.extract',
        model: SCHEDULE_VISION_FALLBACK_MODEL,
        outcome: 'failure',
        durationMs: Date.now() - startedAt,
        errorCode: classifyProviderFault(fallbackError)?.code,
        runtime: process.env.NEXT_RUNTIME ?? 'nodejs',
      });
      throw fallbackError;
    }
  }

  recordAi({
    feature: 'golf_schedule_vision',
    action: 'golf.scheduleVision.extract',
    model: SCHEDULE_VISION_MODEL,
    outcome: 'success',
    durationMs: Date.now() - startedAt,
    inputTokens: res.usage?.inputTokens,
    outputTokens: res.usage?.outputTokens,
    runtime: process.env.NEXT_RUNTIME ?? 'nodejs',
  });

  await recordVisionSpend(res.usage, playerId ?? null);
  return reconcileDays(res.output, await verification);
}

/**
 * Blank the days of any class the two reads disagree about. Pure; exported for
 * tests. `secondRead` is the day-only pass; see DAY_VERIFY_PROMPT.
 *
 * WHY BLANK RATHER THAN PICK A WINNER. Measured on a real Banner screenshot
 * (Guilford, Fall 2026, four classes) whose day pills are ~16px wide — and note
 * the source screenshot is 1600px wide against a 1568px transmit limit, so this
 * is the resolution the portal itself produced, not something we downscaled
 * away. There is no sharper version of this image to ask for:
 *
 *   - the day-only pass misread ONE class (Marketing Management: read Wed/Fri,
 *     actually Mon/Wed/Fri) in 4 of 4 runs. Systematic, not noise.
 *   - a best-of-three majority vote SHIPPED that wrong reading in 2 of 3 runs,
 *     because two passes made the same mistake and outvoted the correct one.
 *     Voting launders a repeated error into confidence.
 *   - blanking on any disagreement shipped ZERO wrong day sets in 3 runs.
 *
 * Also measured and rejected: slicing the page into native-resolution columns
 * (3/4, and it raised confidence while lowering accuracy — the worst
 * combination), trimming margins (no scale gain, content spans full width), and
 * reading the pill strip by position rather than letter (8/16 vs 10/16).
 *
 * The intersection or the union of two disagreeing reads is still a guess, and
 * a guess is the thing this exists to prevent: a coach seeing no Monday class
 * believes the player is free at 1pm Monday. A blank is one tap to fix in the
 * confirm step (which renders per-class day toggles and a "Missing days" badge);
 * a confident wrong day is never questioned.
 */
export function applyDayVerification(
  extraction: ScheduleExtraction,
  secondRead: { course_name: string; days: ScheduleExtraction['classes'][number]['days'] }[],
): ScheduleExtraction {
  const second = new Map(secondRead.map((c) => [classKey(c.course_name), c.days]));
  const disputed: string[] = [];

  const classes = extraction.classes.map((c) => {
    if (c.days.length === 0) return c;
    const other = second.get(classKey(c.course_name));
    // No matching row in the second read is not disagreement — it is silence,
    // and silence should not erase a reading.
    if (!other) return c;
    const same =
      other.length === c.days.length && [...c.days].sort().join() === [...other].sort().join();
    if (same) return c;

    disputed.push(c.course_name || c.course_code || 'a class');
    return {
      ...c,
      days: [],
      confidence: Math.min(c.confidence, 0.4),
      note: c.note || 'Meeting days were unclear in the screenshot — please set them.',
    };
  });

  if (disputed.length === 0) return { ...extraction, classes };

  return {
    ...extraction,
    classes,
    image_quality: extraction.image_quality === 'good' ? 'fair' : extraction.image_quality,
    warnings: [
      ...extraction.warnings,
      `Two reads of this screenshot disagreed on the meeting days for ${disputed.join(', ')}, so those days were left blank rather than guessed. Please set them below.`,
    ],
  };
}

/** What the day-only second read answers: the meeting days of each class by name. */
type DayRead = z.infer<typeof dayVerifySchema>['classes'];

/**
 * The day-only second read. Started with the primary read, so it cannot wait to learn whether there is anything to verify: a
 * screenshot that is not a schedule, or has no classes with days, has paid for a read that `reconcileDays` then drops.
 *
 * Never throws and never rejects: a verification pass that fails is no second opinion, and the extraction stays exactly as it
 * was. Losing the second opinion is a smaller harm than losing the import.
 */
async function readDayVerification(images: ScheduleImageInput[], playerId: string | null): Promise<DayRead | null> {
  const startedAt = Date.now();
  try {
    const verify = await generateText({
      // Same account choice as the primary read. This one fails SILENTLY — the
      // catch below returns no second read — so on the gateway account it
      // degraded without a trace: days never got the second read that exists
      // to blank the ones the two passes disagree about.
      model: resolveModelProvider(SCHEDULE_VISION_FALLBACK_MODEL),
      output: Output.object({ schema: dayVerifySchema }),
      messages: [
        {
          role: 'user',
          content: [
            ...images.map((img) => ({
              type: 'file' as const,
              data: img.base64,
              mediaType: img.mediaType,
            })),
            { type: 'text' as const, text: DAY_VERIFY_PROMPT },
          ],
        },
      ],
      // Same PII vector and same opt-in requirement as extractScheduleFromImage
      // above — see that call site's comment.
      experimental_telemetry: {
        isEnabled: true,
        functionId: 'golf.scheduleVision.verify',
        recordInputs: false,
        recordOutputs: false,
      },
    });
    await recordVisionSpend(verify.usage, playerId);
    recordAi({
      feature: 'golf_schedule_vision',
      action: 'golf.scheduleVision.verify',
      model: SCHEDULE_VISION_FALLBACK_MODEL,
      outcome: 'success',
      durationMs: Date.now() - startedAt,
      inputTokens: verify.usage?.inputTokens,
      outputTokens: verify.usage?.outputTokens,
      runtime: process.env.NEXT_RUNTIME ?? 'nodejs',
    });
    return verify.output.classes;
  } catch (error) {
    recordAi({
      feature: 'golf_schedule_vision',
      action: 'golf.scheduleVision.verify',
      model: SCHEDULE_VISION_FALLBACK_MODEL,
      outcome: 'failure',
      durationMs: Date.now() - startedAt,
      errorCode: classifyProviderFault(error)?.code,
      runtime: process.env.NEXT_RUNTIME ?? 'nodejs',
    });
    return null;
  }
}

/** Apply the second read to the first: a schedule with days to check, and a second read that answered. Otherwise the extraction as it was. */
function reconcileDays(extraction: ScheduleExtraction, secondRead: DayRead | null): ScheduleExtraction {
  const withDays = extraction.classes.filter((c) => c.days.length > 0);
  if (!extraction.is_class_schedule || withDays.length === 0 || !secondRead) return extraction;
  return applyDayVerification(extraction, secondRead);
}

/**
 * Write this call into the same ledger every other LLM call uses.
 *
 * This path was invisible. `golf_coachhelm_llm_calls` is the only record of
 * model spend the product has — the admin console reads it, `checkBudget` reads
 * the daily rollup derived from it — and schedule vision wrote nothing to it.
 * That is the worst possible thing to leave unmetered here: it is the ONE call
 * in the app that runs on Opus against IMAGES, and a screenshot is thousands of
 * input tokens before a word of prompt. Several schedule imports could outspend
 * a month of chat and leave no trace in any number anyone looks at.
 *
 * Note the model id: `anthropic/claude-opus-4.8` is not in
 * MODEL_COST_USD_PER_MTOK (which carries `opus-4-7`, hyphenated), so pricing
 * falls through to the deliberately-conservative unknown-model rate. That is
 * the right failure direction — an unpriced model over-charges rather than
 * billing zero — but it means these figures are an upper bound, not an invoice.
 *
 * Accounting must never break an import: a coach who uploaded a valid schedule
 * gets their classes even if the ledger insert fails.
 */
async function recordVisionSpend(
  usage: { inputTokens?: number; outputTokens?: number } | undefined,
  playerId: string | null,
): Promise<void> {
  try {
    const promptTokens = usage?.inputTokens ?? 0;
    const completionTokens = usage?.outputTokens ?? 0;
    // A call the provider did not measure still happened. Logging a zero-token
    // row keeps the COUNT honest while making it obvious the cost is unknown.
    const admin = createAdminClient();
    const { error } = await admin.from('golf_coachhelm_llm_calls').insert({
      task: 'schedule_vision',
      coach_id: null,
      player_id: playerId,
      prompt_hash: 'schedule-image',
      model_id: SCHEDULE_VISION_MODEL,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      cost_usd: estimateCostUsd(SCHEDULE_VISION_MODEL, promptTokens, completionTokens),
      citations: null,
      verified: false,
      fallback_to_template: false,
    });
    // A refused row is unmetered Opus spend. 2026-12-10: the task CHECK refused
    // every row (23514) and nobody saw it, because this error was never read.
    if (error) {
      await logServerError(
        `schedule-vision: ledger row refused (${error.code ?? 'unknown'}): ${error.message}`,
        { action: 'golf.scheduleVision.ledger' },
        'warning',
      );
    }
  } catch {
    // Never fail a schedule import because accounting hiccuped.
  }
}

// ============================================================================
// Mapping into the existing ParsedClass pipeline
// ============================================================================

const DAY_TO_PARSED: Record<z.infer<typeof meetingDaySchema>, string> = {
  MON: 'M',
  TUE: 'T',
  WED: 'W',
  THU: 'Th',
  FRI: 'F',
  SAT: 'Sa',
  SUN: 'Su',
};

/** Defensive re-validation: keep only well-formed "HH:MM", else ''. */
export function normalizeTime24(value: string): string {
  const m = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  const hours = Number(m[1] ?? -1);
  const minutes = Number(m[2] ?? -1);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * "Bryan Hall 213" → { building: "Bryan Hall", room: "213" } (Banner order).
 * "627 Thackeray Hall" → { building: "Thackeray Hall", room: "627" }
 * (PeopleSoft prints room BEFORE building).
 */
export function splitLocation(location: string): { building: string; room: string } {
  const trimmed = location.trim();
  if (!trimmed) return { building: '', room: '' };
  const parts = trimmed.split(/\s+/);
  if (parts.length > 1) {
    const first = parts[0] ?? '';
    const last = parts[parts.length - 1] ?? '';
    if (/\d/.test(last)) {
      return { building: parts.slice(0, -1).join(' '), room: last };
    }
    if (/\d/.test(first)) {
      return { building: parts.slice(1).join(' '), room: first };
    }
  }
  return { building: trimmed, room: '' };
}

export interface MappedScheduleResult {
  classes: ParsedClass[];
  warnings: string[];
  term: string;
  imageQuality: ScheduleExtraction['image_quality'];
}

export function mapExtractionToParsedClasses(
  extraction: ScheduleExtraction,
): MappedScheduleResult {
  const semester = detectSemester(extraction.term || '');
  const warnings = [...extraction.warnings];

  const classes: ParsedClass[] = extraction.classes.map((c) => {
    const start = normalizeTime24(c.start_time);
    const end = normalizeTime24(c.end_time);
    if ((c.start_time && !start) || (c.end_time && !end)) {
      warnings.push(
        `Couldn't confirm the meeting time for ${c.course_code || c.course_name} — please check it.`,
      );
    }
    if (c.confidence < 0.6) {
      warnings.push(
        `Low confidence on ${c.course_code || c.course_name}${c.note ? ` (${c.note})` : ''} — please double-check it.`,
      );
    } else if (c.note) {
      warnings.push(`${c.course_code || c.course_name}: ${c.note}`);
    }
    const { building, room } = splitLocation(c.location);
    return {
      id: crypto.randomUUID(),
      course_code: c.course_code.trim(),
      course_name: c.course_name.trim() || c.course_code.trim(),
      instructor: c.instructor.trim(),
      days: c.days.map((d) => DAY_TO_PARSED[d]),
      start_time: start,
      end_time: end,
      location: c.location.trim(),
      building,
      room,
      credits: null,
      semester,
    };
  });

  return {
    classes,
    warnings,
    term: extraction.term,
    imageQuality: extraction.image_quality,
  };
}
