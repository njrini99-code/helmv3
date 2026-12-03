/**
 * How an error the page didn't catch is counted where the page counts its own failures.
 *
 * The window handlers (error-logging.ts `setupGlobalErrorHandlers`) write every such error to the Bridge's error log.
 * On their own they can't tell a Clubhouse session that something failed: the session's failure count comes from the
 * Clubhouse's signal queue, and src/lib may not import the Clubhouse. So the Clubhouse shell sets a reporter here while
 * it is mounted (`useChSignals`), and the handlers hand each error they write to it. The reporter queues a failure
 * signal (CH-1955) and calls `deliver` with that signal's place, so the one row written carries it and the Bridge stamps
 * that row rather than writing a second. With no reporter set (a page outside the Clubhouse), `deliver` runs at once
 * with no signal, and the handlers write what they always did.
 */

/** Where the failure signal sits in its session (the Clubhouse's `ChSignalRef`), carried by the row as `chSignal`. */
export type UncaughtErrorSignal = Readonly<Record<string, unknown>>;

/** Writes the report, with the signal it reports when there is one. */
export type DeliverUncaughtError = (signal: UncaughtErrorSignal | null) => void;

/** Counts one uncaught error and calls `deliver` once, now or a little later (a signal held for the queue's configure). */
export type UncaughtErrorReporter = (error: Error, deliver: DeliverUncaughtError) => void;

let current: UncaughtErrorReporter | null = null;

/** Sets the reporter. Returns the call that takes it away again, which does nothing once another has replaced it. */
export function setUncaughtErrorReporter(reporter: UncaughtErrorReporter): () => void {
  current = reporter;
  return () => {
    if (current === reporter) current = null;
  };
}

/**
 * Hands one written error to the reporter, or delivers it with no signal when none is set. `deliver` runs once: a
 * reporter that throws still leaves the error written, and one that calls `deliver` twice writes it once.
 */
export function reportUncaughtError(error: Error, deliver: DeliverUncaughtError): void {
  let delivered = false;
  const once: DeliverUncaughtError = (signal) => {
    if (delivered) return;
    delivered = true;
    deliver(signal);
  };
  const reporter = current;
  if (!reporter) {
    once(null);
    return;
  }
  try {
    reporter(error, once);
  } catch {
    once(null);
  }
}
