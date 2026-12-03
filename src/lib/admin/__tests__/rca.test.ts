import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * `generateText` is the only network-shaped dependency, so it is the only
 * thing mocked; `Output` stays the real SDK helper, so the response format
 * the model would receive is the real one. `resolveModelProvider` is left
 * real — with no ANTHROPIC_API_KEY set it just returns the bare gateway-id
 * string, which the mocked `generateText` never actually dispatches anywhere.
 * rca-sdk.test.ts runs the real SDK end to end.
 */
const { generateText, recordAi } = vi.hoisted(() => ({
  generateText: vi.fn(),
  recordAi: vi.fn(),
}));
vi.mock('ai', async (importOriginal) => ({ ...(await importOriginal<typeof import('ai')>()), generateText }));
vi.mock('@/lib/observability/metrics', () => ({ recordAi }));

import {
  buildRcaContextText,
  runRcaAnalysis,
  rcaAnalysisSchema,
  withCanonicalPrefix,
  type RcaSourceContext,
} from '@/lib/admin/rca';
import { deriveRcaCategory } from '@/lib/admin/rca-category';

const baseContext: RcaSourceContext = {
  fingerprint: 'fp-1',
  incidentReport: 'REPORT BODY',
  rawStacks: [],
  classificationKind: null,
  sourceFilePath: null,
};

describe('buildRcaContextText', () => {
  it('always includes the fingerprint and the incident report', () => {
    const text = buildRcaContextText(baseContext);
    expect(text).toContain('Fingerprint: fp-1');
    expect(text).toContain('--- Incident report ---\nREPORT BODY');
  });

  it('omits classification/source-file/deploy sections when absent, includes them when present', () => {
    const withoutExtras = buildRcaContextText(baseContext);
    expect(withoutExtras).not.toContain('Incident classification');
    expect(withoutExtras).not.toContain('Source file');
    expect(withoutExtras).not.toContain('Nearby deploys');

    const withExtras = buildRcaContextText({
      ...baseContext,
      classificationKind: 'defect',
      sourceFilePath: 'src/lib/golf/foo.ts',
      nearbyDeploys: [{ sha: 'abc1234', time: '2026-08-24T00:00:00Z' }],
    });
    expect(withExtras).toContain('Incident classification: defect');
    expect(withExtras).toContain('Source file (resolved from the feature registry): src/lib/golf/foo.ts');
    expect(withExtras).toContain('Nearby deploys (most recent first):\n- 2026-08-24T00:00:00Z sha=abc1234');
  });

  it('includes at most 3 raw stacks, in order, even when more are supplied', () => {
    const text = buildRcaContextText({
      ...baseContext,
      rawStacks: ['stack-A', 'stack-B', 'stack-C', 'stack-D'],
    });
    expect(text).toContain('Stack trace 1:\nstack-A');
    expect(text).toContain('Stack trace 2:\nstack-B');
    expect(text).toContain('Stack trace 3:\nstack-C');
    expect(text).not.toContain('stack-D');
  });

  it('caps the assembled text at ~20k chars rather than growing unbounded', () => {
    const text = buildRcaContextText({
      ...baseContext,
      incidentReport: 'x'.repeat(50_000),
    });
    expect(text.length).toBeLessThan(21_000);
    expect(text).toContain('[context truncated at 20000 chars]');
  });
});

describe('runRcaAnalysis', () => {
  beforeEach(() => {
    generateText.mockReset();
    recordAi.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns unconfigured and never calls the model when ANTHROPIC_API_KEY is unset', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');

    const result = await runRcaAnalysis(baseContext);

    expect(result.status).toBe('unconfigured');
    if (result.status === 'unconfigured') {
      expect(result.message).toContain('ANTHROPIC_API_KEY');
    }
    expect(generateText).not.toHaveBeenCalled();
  });

  it('treats a blank-but-present key the same as absent (vercel env pull masking)', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '   ');

    const result = await runRcaAnalysis(baseContext);

    expect(result.status).toBe('unconfigured');
    expect(generateText).not.toHaveBeenCalled();
  });

  it('returns ok with the model output plus a stamped model id and generatedAt', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-key');
    generateText.mockResolvedValue({
      output: {
        probableCause: 'Null pointer in the save path',
        suspectFiles: [{ path: 'src/lib/golf/foo.ts', reason: 'named in the stack trace' }],
        suggestedFix: 'Guard the null case',
        confidence: 'high',
        relatedFingerprints: [],
        category: 'fix-here',
      },
    });

    const before = Date.now();
    const result = await runRcaAnalysis(baseContext);
    const after = Date.now();

    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.analysis.probableCause).toBe('Null pointer in the save path');
      expect(result.analysis.model).toBe('anthropic/claude-sonnet-5');
      const generatedAtMs = Date.parse(result.analysis.generatedAt);
      expect(generatedAtMs).toBeGreaterThanOrEqual(before);
      expect(generatedAtMs).toBeLessThanOrEqual(after);
      // Round-trips through the same schema getStoredRcaAnalysis validates
      // stored rows with — proves the two stay in sync.
      expect(rcaAnalysisSchema.safeParse(result.analysis).success).toBe(true);
      // The verdict is folded into suggestedFix as the canonical opening
      // deriveRcaCategory reads, and is NOT persisted as its own field — the
      // stored shape must keep parsing every analysis already in admin_events.
      expect(result.analysis.suggestedFix).toBe('FIX HERE — Guard the null case');
      expect(deriveRcaCategory(result.analysis.suggestedFix)).toBe('fix-here');
      expect('category' in result.analysis).toBe(false);
    }

    const call = generateText.mock.calls[0]?.[0];
    // `instructions` + `prompt`, never `messages` — see the comment in
    // runRcaAnalysis for why: the installed AI SDK rejects a system-role
    // entry inside `messages` unless `allowSystemInMessages` is set.
    expect(call.messages).toBeUndefined();
    expect(typeof call.instructions).toBe('string');
    expect(call.prompt).toContain('fp-1');

    // Sentry AI observability opt-in (Phase A finding §(a)): the prompt here
    // is the incident report + up to 3 raw stack traces — no prompt/output
    // belongs in Sentry from this call.
    expect(call.experimental_telemetry).toEqual({
      isEnabled: true,
      functionId: 'admin.rca',
      recordInputs: false,
      recordOutputs: false,
    });
  });

  it('asks the model for an explicit verdict — the category enum is on the schema it receives', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-key');
    generateText.mockResolvedValue({
      output: {
        probableCause: 'x',
        suspectFiles: [],
        suggestedFix: 'y',
        confidence: 'low',
        relatedFingerprints: [],
        category: 'needs-more-evidence',
      },
    });
    const result = await runRcaAnalysis(baseContext);
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(deriveRcaCategory(result.analysis.suggestedFix)).toBe('needs-more-evidence');
    }
    const output = generateText.mock.calls[0]?.[0].output;
    // The JSON schema the model is asked to answer in must carry `category`,
    // so the SDK validates the verdict rather than trusting free prose.
    expect(output.name).toBe('object');
    const format = await output.responseFormat;
    expect(format.type).toBe('json');
    expect(format.schema.properties.category.enum).toContain('fix-here');
  });

  it('records helm.ai.* success on a completed analysis', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-key');
    generateText.mockResolvedValue({
      output: {
        probableCause: 'Null pointer in the save path',
        suspectFiles: [],
        suggestedFix: 'Guard the null case',
        confidence: 'high',
        relatedFingerprints: [],
      },
      usage: { inputTokens: 900, outputTokens: 150 },
    });

    await runRcaAnalysis(baseContext);

    expect(recordAi).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'admin_rca',
        action: 'admin.rca.analyze',
        outcome: 'success',
        inputTokens: 900,
        outputTokens: 150,
      }),
    );
  });

  it('returns error, never throws, when the model call fails', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-key');
    generateText.mockRejectedValue(new Error('model unavailable'));

    const result = await runRcaAnalysis(baseContext);

    expect(result).toEqual({ status: 'error', message: 'model unavailable' });
  });

  it('records helm.ai.* failure when the model call fails', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-key');
    generateText.mockRejectedValue(new Error('model unavailable'));

    await runRcaAnalysis(baseContext);

    expect(recordAi).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'admin_rca',
        action: 'admin.rca.analyze',
        outcome: 'failure',
      }),
    );
  });
});

describe('withCanonicalPrefix', () => {
  it('opens free prose with the canonical phrase for the verdict', () => {
    expect(withCanonicalPrefix('already-fixed', 'commit abc123 removed the call')).toBe(
      'ALREADY FIXED — commit abc123 removed the call',
    );
    expect(withCanonicalPrefix('not-a-defect', 'client navigated away mid-stream')).toBe(
      'NOT A DEFECT — client navigated away mid-stream',
    );
  });

  it('never doubles a prefix the model already wrote', () => {
    expect(withCanonicalPrefix('fix-here', 'FIX HERE — src/x.ts: guard null')).toBe('FIX HERE — src/x.ts: guard null');
    expect(withCanonicalPrefix('fix-here', '**Already fixed** in #1900')).toBe('**Already fixed** in #1900');
  });

  it('every verdict derives back to its own category', () => {
    for (const v of ['fix-here', 'already-fixed', 'not-a-defect', 'needs-more-evidence'] as const) {
      expect(deriveRcaCategory(withCanonicalPrefix(v, 'because'))).toBe(v);
      expect(deriveRcaCategory(withCanonicalPrefix(v, ''))).toBe(v);
    }
  });
});
