import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Two duplicate-capture fixes from
 * docs/observability/SENTRY_PHASE_A_FINDINGS.md §(b)/(c):
 *
 * Bug 3 — Lift Lab reproduced the Baseball/Golf "typed control-flow class
 * escapes to onRequestError and mints a second Sentry issue" bug, because
 * `sharedIgnoreErrors` was never updated when withLiftingAction shipped its
 * own three typed classes. This suite asserts all three now match the SDK's
 * `ignoreErrors` list Sentry.init receives, and that a GENUINE Lifting
 * failure (any other error name) does NOT.
 *
 * Bug 4 (structural) — `Sentry.captureRequestError` used to run
 * UNCONDITIONALLY in onRequestError, regardless of whether the throw site
 * already sent the exact same error to Sentry itself via
 * logServerException/logError (which set the `__helmBridgeLogged` marker).
 * This suite asserts captureRequestError is skipped for an already-marked
 * error and still fires for one that was never logged.
 */
const mocks = vi.hoisted(() => ({
  init: vi.fn(),
  captureRequestError: vi.fn(),
  logServerException: vi.fn(async () => {}),
  scopeTags: [] as Array<[string, string]>,
  vercelAIIntegration: vi.fn((opts: unknown) => ({ name: 'VercelAI', opts })),
}));
vi.mock('@sentry/nextjs', () => ({
  init: mocks.init,
  vercelAIIntegration: mocks.vercelAIIntegration,
  consoleLoggingIntegration: () => ({ name: 'ConsoleLogging' }),
  captureConsoleIntegration: () => ({ name: 'CaptureConsole' }),
  captureRequestError: mocks.captureRequestError,
  withScope: (fn: (scope: { setTag: (k: string, v: string) => void }) => void) =>
    fn({ setTag: (k: string, v: string) => mocks.scopeTags.push([k, v]) }),
}));
vi.mock('@supabase/supabase-js/tracing', () => ({}));
vi.mock('@/lib/observability/register-process-error-handlers', () => ({
  registerProcessErrorHandlers: vi.fn(),
}));
vi.mock('@/lib/admin/deploy-marker', () => ({ recordDeployMarker: vi.fn(async () => {}) }));
vi.mock('@/lib/server-error-logger', () => ({
  logServerException: mocks.logServerException,
}));

import { register, onRequestError } from '@/instrumentation';
import { markBridgeLogged } from '@/lib/bridge-logged-marker';
import { enforceMetricAttributeAllowlist } from '@/lib/observability/metrics';

const baseRequest = { path: '/golf/dashboard', method: 'GET', headers: {} };
const baseErrorContext = {
  routerKind: 'App Router' as const,
  routePath: '/golf/dashboard',
  routeType: 'render',
};

describe('sharedIgnoreErrors — Lift Lab control-flow classes', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    mocks.init.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('ignores all three withLiftingAction typed control-flow classes', async () => {
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    expect(ignoreErrors).toContain('LiftingUnauthorizedError');
    expect(ignoreErrors).toContain('LiftingNoOrgError');
    expect(ignoreErrors).toContain('LiftingForbiddenError');
  });

  it('does NOT ignore a genuine Lifting failure', async () => {
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    expect(ignoreErrors).not.toContain('LiftingDatabaseWriteFailedError');
    expect(ignoreErrors).not.toContain('TypeError');
  });

  it('applies the same ignoreErrors list on both the node and edge Sentry.init calls', async () => {
    await register();
    vi.stubEnv('NEXT_RUNTIME', 'edge');
    mocks.init.mockClear();
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    expect(ignoreErrors).toContain('LiftingUnauthorizedError');
  });
});

describe('onRequestError — captureRequestError respects __helmBridgeLogged', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    mocks.captureRequestError.mockClear();
    mocks.logServerException.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('captures an UNMARKED error (never been through the approved pipeline)', async () => {
    const err = new Error('first time seeing this');
    await onRequestError(err, baseRequest, baseErrorContext);
    expect(mocks.captureRequestError).toHaveBeenCalledTimes(1);
    expect(mocks.captureRequestError).toHaveBeenCalledWith(err, baseRequest, baseErrorContext);
  });

  it('does NOT capture a MARKED error — the throw site already sent this exact error to Sentry', async () => {
    const err = new Error('already logged at the throw site');
    markBridgeLogged(err);
    await onRequestError(err, baseRequest, baseErrorContext);
    expect(mocks.captureRequestError).not.toHaveBeenCalled();
  });

  it('a marked error still skips the Bridge write too (unchanged existing behavior)', async () => {
    const err = new Error('already logged');
    markBridgeLogged(err);
    await onRequestError(err, baseRequest, baseErrorContext);
    expect(mocks.logServerException).not.toHaveBeenCalled();
  });

  it('an unmarked error still gets a Bridge write (unchanged existing behavior)', async () => {
    const err = new Error('never logged before');
    await onRequestError(err, baseRequest, baseErrorContext);
    expect(mocks.logServerException).toHaveBeenCalledTimes(1);
  });

  // Review of Phase C (2026-09-03): withLiftingAction logs these via
  // logServerEvent (which never marks the error) and re-raises, so without the
  // name skip every "not signed in" / "no org" / "no edit access" request wrote
  // a second admin_events row labelled as an unhandled 500.
  it.each(['LiftingUnauthorizedError', 'LiftingNoOrgError', 'LiftingForbiddenError', 'GolfDemoReadOnlyError'])(
    'skips the Bridge write for the re-raised control-flow class %s even when unmarked',
    async (name) => {
      const err = new Error('expected control flow');
      err.name = name;
      await onRequestError(err, baseRequest, baseErrorContext);
      expect(mocks.logServerException).not.toHaveBeenCalled();
    },
  );

  it('still writes a genuine Lifting failure that merely shares the prefix', async () => {
    const err = new Error('boom');
    err.name = 'LiftingSetSaveFailed';
    await onRequestError(err, baseRequest, baseErrorContext);
    expect(mocks.logServerException).toHaveBeenCalledTimes(1);
  });
});

describe('onRequestError — the product UI the request was serving', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    mocks.captureRequestError.mockClear();
    mocks.logServerException.mockClear();
    mocks.scopeTags.length = 0;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const loggedTags = () =>
    (mocks.logServerException.mock.calls[0] as unknown as [unknown, { tags?: Record<string, string> }])[1].tags;

  it('tags a Clubhouse page failure ui=clubhouse in Sentry and on the Bridge row', async () => {
    await onRequestError(new Error('render failed'), baseRequest, baseErrorContext);
    expect(mocks.captureRequestError).toHaveBeenCalledTimes(1);
    expect(mocks.scopeTags).toEqual([['ui', 'clubhouse']]);
    expect(loggedTags()).toEqual({ ui: 'clubhouse' });
  });

  it('tags an API route called from a Clubhouse page by its Referer', async () => {
    const request = {
      path: '/api/coachhelm/v3/chat/stream',
      method: 'POST',
      headers: { referer: 'https://helm.example/golf/dashboard/coachhelm' },
    };
    await onRequestError(new Error('stream failed'), request, { ...baseErrorContext, routeType: 'route' });
    expect(loggedTags()).toEqual({ ui: 'clubhouse' });
  });

  it("tags an admin page failure ui=bridge by its own path, never by a Clubhouse Referer", async () => {
    const request = { path: '/admin/errors', method: 'GET', headers: { referer: 'https://helm.example/golf/dashboard' } };
    await onRequestError(new Error('admin failed'), request, baseErrorContext);
    expect(mocks.captureRequestError).toHaveBeenCalledTimes(1);
    expect(mocks.scopeTags).toEqual([['ui', 'bridge']]);
    expect(loggedTags()).toEqual({ ui: 'bridge' });
  });

  it('leaves a failure outside Clubhouse and the Bridge untagged', async () => {
    const request = { path: '/baseball/dashboard', method: 'GET', headers: {} };
    await onRequestError(new Error('baseball failed'), request, baseErrorContext);
    expect(mocks.captureRequestError).toHaveBeenCalledTimes(1);
    expect(mocks.scopeTags).toEqual([]);
    expect(loggedTags()).toBeUndefined();
  });
});

/**
 * enableMetrics/beforeSendMetric wiring. Read live from the installed SDK's
 * own source (node_modules/@sentry/core/build/cjs/metrics/internal.js):
 * `metricsEnabled = enableMetrics ?? _experiments?.enableMetrics ?? true` —
 * metrics already send with the option unset, contradicting
 * docs/observability/SENTRY_SDK_API_VERIFICATION.md's claim that they
 * "would currently be dropped". Set explicitly anyway (belt-and-suspenders
 * against a future SDK default change) and beforeSendMetric wired to
 * metrics.ts's own dimension-allowlist enforcer — its header says this hook
 * is "the second, independent line of defence against a PII leak" and was
 * built un-wired; this pins that it is actually reachable from Sentry.init,
 * not just exported.
 */
describe('onRequestError — a client-aborted RSC stream is not an incident', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    mocks.init.mockClear();
    mocks.logServerException.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // 260 admin_events rows across nine /golf/dashboard/* fingerprints in the
  // 72h to 2026-09-09, every one "The destination stream closed early." with
  // zero affected users: the browser navigated away while the RSC payload
  // was still streaming. Next reports that through onRequestError as an
  // unhandled render error; it is the request being abandoned, not a page
  // failing.
  it('skips the Bridge write for "The destination stream closed early."', async () => {
    for (const message of ['The destination stream closed early.', 'The destination stream closed early']) {
      await onRequestError(new Error(message), baseRequest, baseErrorContext);
    }
    expect(mocks.logServerException).not.toHaveBeenCalled();
  });

  it('still writes a stream error that merely mentions closing', async () => {
    await onRequestError(
      new Error('The destination stream closed early. Underlying cause: ECONNRESET on the database socket'),
      baseRequest,
      baseErrorContext,
    );
    expect(mocks.logServerException).toHaveBeenCalledTimes(1);
  });

  it('Sentry ignores it too, on both runtimes', async () => {
    await register();
    for (const call of mocks.init.mock.calls) {
      const ignoreErrors = call[0].ignoreErrors as unknown[];
      const matches = ignoreErrors.some(
        (entry) => entry instanceof RegExp && entry.test('The destination stream closed early.'),
      );
      expect(matches).toBe(true);
    }
  });
});

describe('Sentry.init — metrics enabled, second-line PII defence wired', () => {
  beforeEach(() => {
    mocks.init.mockClear();
  });

  // Sentry 11 removed enableMetrics/enableLogs: metrics and logs are always on, so the init carries neither.
  it('wires beforeSendMetric, keeps the v10 trace model and data baseline on the Node runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    await register();
    const opts = mocks.init.mock.calls[0]![0];
    expect(opts.enableMetrics).toBeUndefined();
    expect(opts.traceLifecycle).toBe('static');
    expect(opts.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpBodies: [] });
    expect(opts.beforeSendMetric).toBe(enforceMetricAttributeAllowlist);
    vi.unstubAllEnvs();
  });

  it('wires beforeSendMetric, keeps the v10 trace model and data baseline on the Edge runtime too', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge');
    await register();
    const opts = mocks.init.mock.calls[0]![0];
    expect(opts.enableMetrics).toBeUndefined();
    expect(opts.traceLifecycle).toBe('static');
    expect(opts.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpBodies: [] });
    expect(opts.beforeSendMetric).toBe(enforceMetricAttributeAllowlist);
    vi.unstubAllEnvs();
  });
});

/**
 * vercelAIIntegration — recordInputs/recordOutputs default flipped to false
 * (Phase A finding, docs/observability/SENTRY_PHASE_A_FINDINGS.md §(a)): this
 * integration was fully configured with recordInputs/recordOutputs:true
 * while being structurally inert (no call site opted in via
 * experimental_telemetry.isEnabled) — one flag away from recording every AI
 * call's prompt/output bodies simultaneously the moment any call site opted
 * in, including a schedule screenshot's raw image bytes and a coach chat
 * prompt carrying a player's first name. Phase C's five real call sites all
 * opt in individually with their own recordInputs/recordOutputs:false; this
 * pins the matching safe default for the global integration, so a FUTURE
 * call site that opts into telemetry without repeating those two flags
 * inherits "do not record" rather than "record everything".
 */
describe('Sentry.init — vercelAIIntegration defaults to NOT recording prompts/outputs', () => {
  beforeEach(() => {
    mocks.init.mockClear();
    mocks.vercelAIIntegration.mockClear();
  });

  it('calls vercelAIIntegration with recordInputs:false, recordOutputs:false', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    await register();
    expect(mocks.vercelAIIntegration).toHaveBeenCalledWith({
      recordInputs: false,
      recordOutputs: false,
    });
    vi.unstubAllEnvs();
  });
});

describe('sharedIgnoreErrors — a HELD migration RPC the app already falls back from', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    mocks.init.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function matches(ignoreErrors: unknown[], message: string): boolean {
    return ignoreErrors.some((p) => (p instanceof RegExp ? p.test(message) : typeof p === 'string' && message.includes(p)));
  }

  // Three ignores were dropped once their migrations were applied in production (all three 2026-10-21, ledger
  // re-checked 2026-11-15): golf_qualifier_selection_reasons (20260929200000), the flight recorder's batch writer
  // helm_debug_record_trace_steps (20261007106000, Sentry -196) and golf_conversation_participants.hidden_at
  // (20261008160000, Sentry -1A0). Each going missing now is a real fault and must page.
  it('no longer drops the PGRST202 auto-capture for golf_qualifier_selection_reasons (applied)', async () => {
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    expect(
      matches(ignoreErrors, 'Could not find the function public.golf_qualifier_selection_reasons(p_qualifier_id) in the schema cache'),
    ).toBe(false);
    expect(matches(ignoreErrors, 'permission denied for function golf_qualifier_selection_reasons')).toBe(false);
  });

  it('no longer drops the PGRST202 auto-capture for helm_debug_record_trace_steps (applied), nor the per-step RPC', async () => {
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    expect(
      matches(ignoreErrors, 'Could not find the function public.helm_debug_record_trace_steps(p_steps, p_trace_id) in the schema cache'),
    ).toBe(false);
    expect(
      matches(ignoreErrors, 'Could not find the function public.helm_debug_record_trace_step(p_layer, p_metadata) in the schema cache'),
    ).toBe(false);
  });

  it('no longer drops the 42703 auto-capture for golf_conversation_participants.hidden_at (applied)', async () => {
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    expect(matches(ignoreErrors, 'column golf_conversation_participants.hidden_at does not exist')).toBe(false);
    expect(matches(ignoreErrors, 'column golf_messages.hidden_at does not exist')).toBe(false);
  });

  // 20260903150000_helm_debug_agent_runs.sql is still HELD (not in the production ledger, 2026-11-15), so its three
  // facades stay ignored by name, and a live helm_debug RPC going missing still pages.
  it('still drops the PGRST202 auto-capture for the three HELD agent-run facades, and only those', async () => {
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    for (const fn of ['helm_debug_record_agent_run', 'helm_debug_list_agent_runs', 'helm_debug_get_agent_run']) {
      expect(matches(ignoreErrors, `Could not find the function public.${fn}(p_run) in the schema cache`)).toBe(true);
    }
    expect(
      matches(ignoreErrors, 'Could not find the function public.helm_debug_record_trace_step(p_layer, p_metadata) in the schema cache'),
    ).toBe(false);
  });

  // Sentry JAVASCRIPT-NEXTJS-1D3 (production, 2026-10-21 to 2026-11-15) was the pre-apply PGRST202 for
  // golf_event_attendance_counts. 20261017102000 is applied in production (2026-11-15), so the ignore is gone: the
  // function going missing now is a real fault and must page.
  it('no longer drops the PGRST202 auto-capture for golf_event_attendance_counts (applied 2026-11-15)', async () => {
    await register();
    const ignoreErrors = mocks.init.mock.calls[0]![0].ignoreErrors as unknown[];
    expect(
      matches(ignoreErrors, 'Could not find the function public.golf_event_attendance_counts(p_event_ids) in the schema cache'),
    ).toBe(false);
    expect(
      matches(ignoreErrors, 'Could not find the function public.golf_player_invited_to_event(p_event_id) in the schema cache'),
    ).toBe(false);
    expect(matches(ignoreErrors, 'permission denied for function golf_event_attendance_counts')).toBe(false);
  });
});
