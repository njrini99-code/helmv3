import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';

/**
 * The self-heal triage cron logged an AI SDK deprecation warning on every run:
 * root-cause analysis called `generateObject`, which the installed SDK (^7)
 * deprecates in favour of `generateText` with an `output` setting.
 *
 * rca.test.ts mocks `ai` away, so it cannot see the warning. This file runs
 * the REAL SDK against an in-memory model and captures every warning the SDK
 * emits through its documented `AI_SDK_LOG_WARNINGS` hook. Only the model
 * itself and the metrics sink are stubbed.
 */
const { recordAi, model } = vi.hoisted(() => ({
  recordAi: vi.fn(),
  model: { current: null as unknown },
}));
vi.mock('@/lib/observability/metrics', () => ({ recordAi }));
vi.mock('@/lib/ai/model-provider', () => ({ resolveModelProvider: () => model.current }));

import { runRcaAnalysis, rcaAnalysisSchema, type RcaSourceContext } from '@/lib/admin/rca';
import { deriveRcaCategory } from '@/lib/admin/rca-category';

const context: RcaSourceContext = {
  fingerprint: 'fp-sdk',
  incidentReport: 'REPORT BODY',
  rawStacks: [],
  classificationKind: null,
  sourceFilePath: null,
};

const verdict = {
  probableCause: 'Null pointer in the save path',
  suspectFiles: [{ path: 'src/lib/golf/foo.ts', reason: 'named in the stack trace' }],
  suggestedFix: 'Guard the null case',
  confidence: 'high',
  relatedFingerprints: [],
  category: 'fix-here',
};

function modelReplying(text: string, finishReason: 'stop' | 'length' = 'stop') {
  return new MockLanguageModelV4({
    doGenerate: {
      content: text ? [{ type: 'text', text }] : [],
      finishReason: { unified: finishReason, raw: finishReason },
      usage: {
        inputTokens: { total: 900, noCache: 900, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 150, text: 150, reasoning: undefined },
      },
      warnings: [],
    },
  });
}

type SdkWarnings = { warnings: Array<{ type: string; setting?: string }> };
const g = globalThis as { AI_SDK_LOG_WARNINGS?: unknown };

describe('runRcaAnalysis on the real AI SDK', () => {
  const logged: SdkWarnings['warnings'] = [];

  beforeEach(() => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-key');
    logged.length = 0;
    recordAi.mockClear();
    g.AI_SDK_LOG_WARNINGS = (options: SdkWarnings) => logged.push(...options.warnings);
  });

  afterEach(() => {
    delete g.AI_SDK_LOG_WARNINGS;
    vi.unstubAllEnvs();
  });

  it('emits no deprecation warning, and returns the same analysis', async () => {
    const mock = modelReplying(JSON.stringify(verdict));
    model.current = mock;

    const result = await runRcaAnalysis(context);

    expect(logged.filter((w) => w.type === 'deprecated')).toEqual([]);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.analysis.probableCause).toBe('Null pointer in the save path');
    expect(result.analysis.suggestedFix).toBe('FIX HERE — Guard the null case');
    expect(deriveRcaCategory(result.analysis.suggestedFix)).toBe('fix-here');
    expect('category' in result.analysis).toBe(false);
    expect(rcaAnalysisSchema.safeParse(result.analysis).success).toBe(true);
    expect(recordAi).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'success', inputTokens: 900, outputTokens: 150 }),
    );

    // The model is still asked for JSON matching the schema, verdict enum included.
    const call = mock.doGenerateCalls[0]!;
    expect(call.responseFormat?.type).toBe('json');
    const schema = (call.responseFormat as { schema?: { properties?: Record<string, { enum?: string[] }> } }).schema;
    expect(schema?.properties?.category?.enum).toContain('fix-here');
  });

  it('a reply that does not match the schema is an error result, never a throw', async () => {
    model.current = modelReplying(JSON.stringify({ ...verdict, category: 'not-a-verdict' }));

    const result = await runRcaAnalysis(context);

    expect(result.status).toBe('error');
    expect(recordAi).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'failure' }));
  });

  it('a reply cut off with no text is an error result, never a throw', async () => {
    model.current = modelReplying('', 'length');

    const result = await runRcaAnalysis(context);

    expect(result.status).toBe('error');
    expect(recordAi).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'failure' }));
  });
});
