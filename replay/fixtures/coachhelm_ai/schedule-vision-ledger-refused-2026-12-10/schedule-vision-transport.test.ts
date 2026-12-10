import { beforeEach, describe, expect, it, vi } from 'vitest';

const { generateText, insert, recordAi } = vi.hoisted(() => ({
  generateText: vi.fn(),
  insert: vi.fn(async () => ({ error: null })),
  recordAi: vi.fn(),
}));

vi.mock('ai', async (importOriginal) => ({ ...(await importOriginal<typeof import('ai')>()), generateText }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn(() => ({ insert })),
  })),
}));
const { logServerError } = vi.hoisted(() => ({ logServerError: vi.fn() }));
vi.mock('@/lib/server-error-logger', () => ({ logServerError }));
vi.mock('@/lib/admin/provider-fault', () => ({ classifyProviderFault: vi.fn(() => null) }));
vi.mock('@/lib/observability/metrics', () => ({ recordAi }));

import { extractScheduleFromImage } from '@/lib/golf/schedule-vision';

describe('schedule vision AI SDK transport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    generateText.mockResolvedValue({
      output: {
        is_class_schedule: false,
        document_kind: 'not a schedule',
        term: '',
        classes: [],
        warnings: [],
        image_quality: 'good',
      },
      usage: { inputTokens: 10, outputTokens: 5 },
    });
  });

  it('sends images as canonical AI SDK v7 file parts', async () => {
    await extractScheduleFromImage([
      { base64: 'base64-image-data', mediaType: 'image/png' },
    ]);

    const request = generateText.mock.calls[0]?.[0];
    const content = request.messages[0].content;

    expect(content[0]).toEqual({
      type: 'file',
      data: 'base64-image-data',
      mediaType: 'image/png',
    });
    expect(content[0]).not.toHaveProperty('image');
    expect(content[1]).toMatchObject({ type: 'text' });
  });
});

/**
 * Sentry AI observability opt-in. Phase A finding
 * (docs/observability/SENTRY_PHASE_A_FINDINGS.md §(a)): this is the
 * STRONGEST PII vector in the app — raw image bytes of a student's class
 * schedule, which can show their full name, university, course numbers/
 * times, and section/CRN data. recordInputs/recordOutputs must be false at
 * BOTH generateText call sites (the primary extraction AND the day-only
 * verification pass), never left to the global integration default.
 */
describe('schedule vision — Sentry AI observability opt-in', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('the primary extraction call opts in with recordInputs/recordOutputs explicitly false', async () => {
    generateText.mockResolvedValueOnce({
      output: { is_class_schedule: false, document_kind: 'x', term: '', classes: [], warnings: [], image_quality: 'good' },
      usage: { inputTokens: 10, outputTokens: 5 },
    });

    await extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);

    const request = generateText.mock.calls[0]?.[0];
    expect(request.experimental_telemetry).toEqual({
      isEnabled: true,
      functionId: 'golf.scheduleVision.extract',
      recordInputs: false,
      recordOutputs: false,
    });
  });

  it('records helm.ai.* success for the primary extraction', async () => {
    generateText.mockResolvedValueOnce({
      output: { is_class_schedule: false, document_kind: 'x', term: '', classes: [], warnings: [], image_quality: 'good' },
      usage: { inputTokens: 10, outputTokens: 5 },
    });

    await extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);

    expect(recordAi).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'golf_schedule_vision',
        action: 'golf.scheduleVision.extract',
        outcome: 'success',
        inputTokens: 10,
        outputTokens: 5,
      }),
    );
  });

  it('the day-verification pass ALSO opts in with recordInputs/recordOutputs false, and records its own helm.ai.* success', async () => {
    generateText
      .mockResolvedValueOnce({
        output: {
          is_class_schedule: true,
          document_kind: 'Banner list view',
          term: 'Fall 2026',
          classes: [
            {
              course_code: 'BIO 101', course_name: 'Intro Biology', section_kind: 'lecture',
              days: ['MON', 'WED'], start_time: '09:00', end_time: '09:50',
              location: 'Sci Hall 214', instructor: 'Staff', confidence: 0.9, note: '',
            },
          ],
          warnings: [],
          image_quality: 'good',
        },
        usage: { inputTokens: 10, outputTokens: 5 },
      })
      .mockResolvedValueOnce({
        output: { classes: [{ course_name: 'Intro Biology', days: ['MON', 'WED'] }] },
        usage: { inputTokens: 4, outputTokens: 2 },
      });

    await extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);

    expect(generateText).toHaveBeenCalledTimes(2);
    const verifyRequest = generateText.mock.calls[1]?.[0];
    expect(verifyRequest.experimental_telemetry).toEqual({
      isEnabled: true,
      functionId: 'golf.scheduleVision.verify',
      recordInputs: false,
      recordOutputs: false,
    });
    expect(recordAi).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'golf.scheduleVision.verify', outcome: 'success' }),
    );
  });

  it('records helm.ai.* failure when the extraction call throws (non-retryable)', async () => {
    generateText.mockRejectedValueOnce(new Error('schema validation failed'));

    await expect(
      extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]),
    ).rejects.toThrow('schema validation failed');

    expect(recordAi).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'golf_schedule_vision',
        action: 'golf.scheduleVision.extract',
        outcome: 'failure',
      }),
    );
  });
});

/**
 * Reading a schedule took the primary read and then the day-only second read, one after the other (Guilford, 8 Dec 2026: 5 s
 * typically, up to 20 s). The second read needs only the images, so it starts with the first.
 */
describe('schedule vision — the two reads run together', () => {
  const primaryResult = {
    output: {
      is_class_schedule: true,
      document_kind: 'Banner list view',
      term: 'Fall 2026',
      classes: [
        { course_code: 'BIO 101', course_name: 'Intro Biology', section_kind: 'lecture', days: ['MON', 'WED'], start_time: '09:00', end_time: '09:50', location: '', instructor: '', confidence: 0.9, note: '' },
      ],
      warnings: [],
      image_quality: 'good',
    },
    usage: { inputTokens: 10, outputTokens: 5 },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts the second read while the first is still out, the first call first', async () => {
    let finishPrimary!: (v: unknown) => void;
    generateText
      .mockImplementationOnce(() => new Promise((resolve) => (finishPrimary = resolve)))
      .mockResolvedValueOnce({ output: { classes: [{ course_name: 'Intro Biology', days: ['MON', 'WED'] }] }, usage: { inputTokens: 4, outputTokens: 2 } });

    const pending = extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);
    await vi.waitFor(() => expect(generateText).toHaveBeenCalledTimes(2));
    expect(generateText.mock.calls[0]![0].experimental_telemetry.functionId).toBe('golf.scheduleVision.extract');
    expect(generateText.mock.calls[1]![0].experimental_telemetry.functionId).toBe('golf.scheduleVision.verify');

    finishPrimary(primaryResult);
    const out = await pending;
    expect(out.classes[0]!.days).toEqual(['MON', 'WED']);
  });

  it('still blanks the days the two reads disagree about, and keeps them when the second read fails', async () => {
    generateText
      .mockResolvedValueOnce(primaryResult)
      .mockResolvedValueOnce({ output: { classes: [{ course_name: 'Intro Biology', days: ['WED'] }] }, usage: { inputTokens: 4, outputTokens: 2 } });
    const disagreed = await extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);
    expect(disagreed.classes[0]!.days).toEqual([]);
    expect(disagreed.warnings.join(' ')).toContain('disagreed');

    vi.clearAllMocks();
    generateText.mockResolvedValueOnce(primaryResult).mockRejectedValueOnce(new Error('verify down'));
    const kept = await extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);
    expect(kept.classes[0]!.days).toEqual(['MON', 'WED']);
    expect(recordAi).toHaveBeenCalledWith(expect.objectContaining({ action: 'golf.scheduleVision.verify', outcome: 'failure' }));
  });
});

/**
 * Production, 2026-12-10 06:59Z: every schedule-vision ledger row was refused by
 * golf_coachhelm_llm_calls_task_check (23514) and nothing said so, because the
 * insert's `{ error }` was never read. The import must still succeed, but the
 * refusal has to reach the Bridge so unmetered Opus spend is visible.
 */
describe('schedule vision — a refused ledger row is reported, never silent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    generateText.mockResolvedValue({
      output: { is_class_schedule: false, document_kind: 'x', term: '', classes: [], warnings: [], image_quality: 'good' },
      usage: { inputTokens: 10, outputTokens: 5 },
    });
  });

  it('logs the refusal and still returns the import', async () => {
    insert.mockResolvedValueOnce({
      error: { code: '23514', message: 'new row for relation "golf_coachhelm_llm_calls" violates check constraint "golf_coachhelm_llm_calls_task_check"' },
    } as never);

    const out = await extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);

    expect(out.is_class_schedule).toBe(false);
    expect(logServerError).toHaveBeenCalledWith(
      expect.stringContaining('ledger row refused (23514)'),
      expect.objectContaining({ action: 'golf.scheduleVision.ledger' }),
      'warning',
    );
  });

  it('logs nothing when the ledger row is written', async () => {
    await extractScheduleFromImage([{ base64: 'img', mediaType: 'image/png' }]);
    expect(logServerError).not.toHaveBeenCalledWith(
      expect.stringContaining('ledger row refused'),
      expect.anything(),
      expect.anything(),
    );
  });
});
