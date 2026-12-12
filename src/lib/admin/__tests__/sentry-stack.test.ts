import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { redactPiiDeep } from '@/lib/observability/redact-pii';
import { fetchReadableStack, looksMinified, sentryEventIdOf, stackTextFromFrames, withReadableStacks, MAX_RESOLVED_PER_PAGE } from '../sentry-stack';

const ID = 'a'.repeat(32);
const MIN = 'Error: boom\n    at t (https://app.example/_next/static/chunks/0abc123def.js:1:48213)';

/**
 * Readable crash traces in the Bridge (6 Dec 2026). The Bridge's copy of a browser crash is written on the phone with the
 * minified stack; Sentry applies the uploaded source maps on its side. A row keeps Sentry's event id and the Bridge reads the
 * trace back by it.
 */
describe('minified stacks', () => {
  it('knows a built chunk from source', () => {
    expect(looksMinified(MIN)).toBe(true);
    expect(looksMinified('Error: x\n    at Home (src/clubhouse/screens/home/Home.tsx:12:5)')).toBe(false);
    expect(looksMinified(null)).toBe(false);
  });
});

describe('the Sentry event id a row kept', () => {
  it('finds it at the top and a few levels down', () => {
    expect(sentryEventIdOf({ sentryEventId: ID })).toBe(ID);
    expect(sentryEventIdOf({ context: { capturedBy: 'console', sentryEventId: ID } })).toBe(ID);
    expect(sentryEventIdOf({ a: { b: { c: { sentryEventId: ID } } } })).toBe(ID);
  });
  it('ignores anything that is not a 32-character hex id', () => {
    expect(sentryEventIdOf({ sentryEventId: 'nope' })).toBeNull();
    expect(sentryEventIdOf({ sentryEventId: 'A'.repeat(32) })).toBeNull();
    expect(sentryEventIdOf(null)).toBeNull();
    expect(sentryEventIdOf('x')).toBeNull();
  });
});

describe('a stack from Sentry’s frames', () => {
  it('reads newest first, with the resolved file, line and column', () => {
    const text = stackTextFromFrames('boom', [
      { filename: 'app/outer.tsx', function: 'outer', lineNo: 3, colNo: 1, inApp: true },
      { filename: 'src/clubhouse/Home.tsx', function: 'Home', lineNo: 42, colNo: 7, inApp: true },
    ]);
    expect(text).toBe('Error: boom\n    at Home (src/clubhouse/Home.tsx:42:7)\n    at outer (app/outer.tsx:3:1)');
  });
  it('marks library frames and survives a nameless one', () => {
    const text = stackTextFromFrames('x', [{ absPath: 'https://a/b.js', lineNo: 1, inApp: false }]);
    expect(text).toContain('at https://a/b.js:1 [library]');
  });
  it('is null with no frames', () => {
    expect(stackTextFromFrames('x', [])).toBeNull();
    expect(stackTextFromFrames('x', undefined)).toBeNull();
  });
});

describe('rows with readable stacks', () => {
  const row = (stack: string | null, id?: string) => ({ stack_trace: stack, metadata: id ? { context: { sentryEventId: id } } : {} });

  it('swaps a minified stack for Sentry’s when the row has an id', async () => {
    const fetchStack = vi.fn(async () => 'READABLE');
    const [out] = await withReadableStacks([row(MIN, ID)], fetchStack);
    expect(out!.stack_trace).toBe('READABLE');
    expect(fetchStack).toHaveBeenCalledWith(ID);
  });

  it('leaves a row with no id, a source stack, or no stack as it was, and asks for none of them', async () => {
    const fetchStack = vi.fn(async () => 'READABLE');
    const rows = [row(MIN), row('Error: x\n    at Home (src/Home.tsx:1:1)', ID), row(null, ID)];
    const out = await withReadableStacks(rows, fetchStack);
    expect(out).toEqual(rows);
    expect(fetchStack).not.toHaveBeenCalled();
  });

  it('keeps the stored stack when Sentry cannot answer', async () => {
    const [a, b] = await withReadableStacks([row(MIN, ID), row(MIN, 'b'.repeat(32))], async (id) => (id === ID ? null : 'OK'));
    expect(a!.stack_trace).toBe(MIN);
    expect(b!.stack_trace).toBe('OK');
    const [c] = await withReadableStacks([row(MIN, ID)], async () => {
      throw new Error('network');
    });
    expect(c!.stack_trace).toBe(MIN);
  });

  it('asks for at most a few events per page', async () => {
    const fetchStack = vi.fn(async () => 'R');
    const rows = Array.from({ length: 12 }, (_, i) => row(MIN, i.toString(16).padStart(32, '0')));
    const out = await withReadableStacks(rows, fetchStack);
    expect(fetchStack).toHaveBeenCalledTimes(MAX_RESOLVED_PER_PAGE);
    expect(out.filter((r) => r.stack_trace === 'R')).toHaveLength(MAX_RESOLVED_PER_PAGE);
  });
});

describe('the id through the Bridge’s own redaction', () => {
  it('is not masked as a token on the way into storage', () => {
    const stored = redactPiiDeep({ component: 'SentryCapture', sentryEventId: ID }) as Record<string, unknown>;
    expect(sentryEventIdOf(stored)).toBe(ID);
  });
});

describe('a stack read back from Sentry', () => {
  it('is redacted like the stored one: an email or a signed URL in the message never reaches the Bridge', async () => {
    vi.stubEnv('SENTRY_READ_TOKEN', 'f'.repeat(64));
    vi.stubEnv('SENTRY_ORG', 'helm');
    vi.stubEnv('SENTRY_PROJECT', 'web');
    const event = {
      entries: [{ type: 'exception', data: { values: [{ value: 'Failed for coach@example.com at https://x.supabase.co/storage/v1/object/sign/a.png?token=abc123', stacktrace: { frames: [{ filename: 'app/page.tsx', lineNo: 3, colNo: 1, function: 'load' }] } }] } }],
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(event), { status: 200 })));
    try {
      const text = await fetchReadableStack(ID);
      expect(text).toContain('at load (app/page.tsx:3:1)');
      expect(text).not.toContain('coach@example.com');
      expect(text).not.toContain('token=abc123');
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
