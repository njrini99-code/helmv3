import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportUncaughtError, setUncaughtErrorReporter } from '../uncaught-error-signal';

/** The seam between the window handlers and the Clubhouse's signal queue (CH-1955): the report is always written, once. */

const error = new Error('Something failed');
let unset: (() => void) | null = null;

afterEach(() => {
  unset?.();
  unset = null;
});

describe('reportUncaughtError', () => {
  it('writes the report at once, with no signal, when no reporter is set', () => {
    const deliver = vi.fn();
    reportUncaughtError(error, deliver);
    expect(deliver).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('hands the error to the reporter, which writes the report with its signal', () => {
    const signal = { sessionId: 'a'.repeat(32), seq: 4, page: 'P014', code: 'CH-1955' };
    unset = setUncaughtErrorReporter((e, deliver) => {
      expect(e).toBe(error);
      deliver(signal);
    });
    const deliver = vi.fn();
    reportUncaughtError(error, deliver);
    expect(deliver).toHaveBeenCalledExactlyOnceWith(signal);
  });

  it('still writes the report when the reporter throws, and never twice', () => {
    unset = setUncaughtErrorReporter((_e, deliver) => {
      deliver(null);
      throw new Error('reporter broke');
    });
    const deliver = vi.fn();
    reportUncaughtError(error, deliver);
    expect(deliver).toHaveBeenCalledOnce();

    unset();
    unset = setUncaughtErrorReporter(() => {
      throw new Error('reporter broke first');
    });
    const second = vi.fn();
    reportUncaughtError(error, second);
    expect(second).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('leaves a later reporter in place when an earlier one is taken away', () => {
    const first = setUncaughtErrorReporter(vi.fn());
    const later = vi.fn((_e: Error, deliver: (s: null) => void) => deliver(null));
    unset = setUncaughtErrorReporter(later);
    first();
    reportUncaughtError(error, vi.fn());
    expect(later).toHaveBeenCalledOnce();
  });
});
