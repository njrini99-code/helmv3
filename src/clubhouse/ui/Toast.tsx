'use client';

import { AnimatePresence, m, useIsPresent } from 'motion/react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { Tooltip } from './Tooltip';
import { CH_DUR, CH_MS, chSpringCurve, chTween } from '../lib/motion';
import { useChReducedMotion } from '../lib/reduced-motion';
import { chSupportsLinear, chThrownExit } from '../lib/sheet-drag';
import { chSignal } from '../lib/signal';

interface ToastItem {
  id: number;
  title: string;
  /** Error toasts say what failed and what to do next; they stay until closed (NP-06). */
  tone: 'done' | 'error';
  body?: string;
  action?: { label: string; run: () => void };
  /** Catalog number (docs/clubhouse/catalog), rendered as data-ch-code. */
  code?: string;
}

export interface ToastInput {
  /** How long it stays before it leaves, when an Undo window needs a set length (the 10 second publish hold). A toast with
   * an action never stays less than `CH_TOAST_ACTION_MS`. */
  holdMs?: number;
  title: string;
  tone?: ToastItem['tone'];
  body?: string;
  action?: ToastItem['action'];
  code?: string;
  /**
   * The failure this error toast tells of is already recorded (useAction's own signal, and chReport where it reports),
   * so the toast is counted but not written as a second incident. An error toast with a code and without this is the
   * incident's only record.
   */
  reported?: boolean;
  /** Ends only this notice's lifetime; aborting never cancels the work it describes. */
  signal?: AbortSignal;
  /** A live notice with the same key leaves as this one arrives, so "Muted" and "Notifications back on" never stack. */
  replace?: string;
  /**
   * Runs once when the notice leaves without its action taken: its clock ran out (it waits while held, hovered or
   * focused), or it was swiped, closed, replaced or pushed out of the stack. Not when its action runs, and not when a
   * team switch or unmount clears the stack (the caller's own cleanup owns that). An Undo's held work commits here.
   */
  onExpire?: () => void;
}

type ShowToast = (toast: ToastInput) => void;

const ToastContext = createContext<ShowToast>(() => {});

export function useToast(): ShowToast {
  return useContext(ToastContext);
}

/** A request's delayed feedback ends on settlement, replacement or unmount, independently of its write. */
export function useDelayedToast() {
  const toast = useToast();
  const currentToast = useRef(toast);
  currentToast.current = toast;
  // Separate collections let new-scope layout effects schedule before the old passive cleanup runs.
  const lifetime = useMemo(() => ({ toast, live: true, cancellations: new Set<() => void>() }), [toast]);
  useEffect(() => {
    lifetime.live = true;
    return () => {
      lifetime.live = false;
      for (const cancel of lifetime.cancellations) cancel();
      lifetime.cancellations.clear();
    };
  }, [lifetime]);
  return useCallback((input: Omit<ToastInput, 'signal'>, delay: number): (() => void) => {
    // A queued save may still finish after its screen leaves; it must not raise old progress over the next screen.
    if (!lifetime.live || lifetime.toast !== currentToast.current) return () => {};
    const controller = new AbortController();
    const timer = window.setTimeout(() => lifetime.toast({ ...input, signal: controller.signal }), delay);
    const cancel = () => {
      window.clearTimeout(timer);
      lifetime.cancellations.delete(cancel);
      controller.abort();
    };
    lifetime.cancellations.add(cancel);
    return cancel;
  }, [lifetime]);
}

/**
 * How long a notice stays: a confirmation 3.5 seconds (motion audit 2026-12-03: 3 to 4 s reads a two-line notice to its
 * end; it was 2.4, motion spec 15 Nov 3.4); an error until it is closed (its X, a swipe, Esc), since a phone has no hover or focus
 * to hold a Retry on screen and WCAG 2.2.1 asks for no time limit on what needs an answer (NP-06). Anything with an action
 * (Undo, Retry) stays at least `CH_TOAST_ACTION_MS`, so an Undo window is the same length on every screen (NP-06). A press
 * anywhere on it pauses the clock (3.4).
 */
const DISMISS_MS = { done: 3500, error: null } as const;
/** A plain confirmation's time on screen, for tests and for callers that time a follow-up to it. */
export const CH_TOAST_DONE_MS = DISMISS_MS.done;
/** The shortest life of a toast with an action: Undo and Retry mean the same ten seconds everywhere (NP-06). */
export const CH_TOAST_ACTION_MS = 10_000;

/**
 * Messages redesign: the one toast, restyled as the page's glass pill at the top (MSG-TOAST-01, 02), while that page is up. It is the
 * same component and stack; the page says it is showing, and the flag decides whether the page does.
 */
let pillOn = false;
const pillSubs = new Set<() => void>();
function setToastPill(on: boolean) {
  pillOn = on;
  for (const f of pillSubs) f();
}
const subscribePill = (f: () => void) => {
  pillSubs.add(f);
  return () => pillSubs.delete(f);
};
export function useToastPill(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    setToastPill(true);
    return () => setToastPill(false);
  }, [on]);
}
/**
 * A done toast shown as the Messages pill: long enough to read the line and reach for it (motion audit 2026-12-03, lane 4:
 * 1.7 s was gone before the eye arrived), shorter than a full card's 3.5 s because the pill says less.
 */
export const PILL_DONE_MS = 3000;
/** Let go after holding one, a toast stays at least this long, so it never vanishes the moment the finger lifts. */
const HELD_RESUME_MS = 1500;
/** A toast swiped this far toward its edge, or flicked, is dismissed (CH-1614). */
const SWIPE_DISMISS_PX = 40;
const SWIPE_FLICK_PX_PER_MS = 0.5;

/** A toast's own clock: it runs out after its time on screen, and stops while a finger holds the toast. `left` is null for a
 * notice that stays until it is closed (an error). */
interface ToastClock {
  left: number | null;
  since: number;
  timer: number | undefined;
  held: boolean;
}

type HoldReason = 'press' | 'hover' | 'focus' | 'hidden';

/** Where a draining bar stands now (1 full, 0 empty), read from its animation's progress. */
function barScale(a: Animation): number {
  const timing = a.effect?.getComputedTiming?.();
  const p = typeof timing?.progress === 'number' ? timing.progress : 0;
  const from = Number(/scaleX\(([\d.]+)\)/.exec(String((a.effect as KeyframeEffect | null)?.getKeyframes?.()[0]?.transform ?? ''))?.[1] ?? 1);
  return Math.max(0, from * (1 - p));
}

/** How long a notice with this tone and action stays, null for until it is closed (NP-06). */
function lifeOf(tone: ToastItem['tone'], action: boolean, holdMs: number | undefined): number | null {
  if (tone === 'error') return null;
  const ms = holdMs ?? (pillOn && !action ? PILL_DONE_MS : DISMISS_MS.done);
  return action ? Math.max(ms, CH_TOAST_ACTION_MS) : ms;
}

/** The open dialog on top, if any (the last one opened is last in the top layer). Clubhouse opens every dialog with showModal (ui/Modal). */
function topModal(): HTMLDialogElement | null {
  const open = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
  return open[open.length - 1] ?? null;
}

/**
 * CH-1812: a modal dialog makes everything outside it inert, and the top layer
 * paints over it, so a toast raised while one is open was unseen, unannounced
 * and its Retry unreachable (seen in Chromium and WebKit). While toasts are up,
 * this follows the open dialog; they render inside it.
 */
function useToastHost(active: boolean): HTMLDialogElement | null {
  const [host, setHost] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!active) {
      setHost(null);
      return;
    }
    const sync = () => setHost(topModal());
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    return () => watch.disconnect();
  }, [active]);
  return host;
}

/**
 * Ink toasts bottom-right (above the tab bar on phones): confirmations 4s, errors 8s.
 *
 * `scope` is whose work the toasts are about (the shell passes the team). When it changes, the stack clears: an old
 * team's confirmation, Undo or Retry never sits over, or acts from, the new team's page (PAGE_PERFORMANCE.md rule 8).
 */
export function ToastProvider({ children, scope = '' }: { children: ReactNode; scope?: string }) {
  const pill = useSyncExternalStore(subscribePill, () => pillOn, () => false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [shownScope, setShownScope] = useState(scope);
  if (scope !== shownScope) {
    // Cleared in the same render that draws the new scope, so not one frame shows the old stack.
    setShownScope(scope);
    setToasts([]);
  }
  const nextId = useRef(1);
  const scoped = useMemo(
    () => ({ scope, lifetimes: new Map<number, () => void>(), clocks: new Map<number, ToastClock>(), expiries: new Map<number, () => void>(), keys: new Map<string, number>() }),
    [scope],
  );
  const currentScope = useRef(scoped);
  currentScope.current = scoped;
  const { lifetimes, clocks, expiries, keys } = scoped;
  const reduced = useChReducedMotion();
  // Release timers and abort listeners on team changes as well as provider unmount.
  useEffect(() => {
    return () => {
      for (const release of lifetimes.values()) release();
      lifetimes.clear();
    };
  }, [lifetimes]);

  const release = useCallback((id: number) => {
    const cleanup = lifetimes.get(id);
    lifetimes.delete(id);
    clocks.delete(id);
    expiries.delete(id);
    for (const [key, owner] of keys) if (owner === id) keys.delete(key);
    cleanup?.();
  }, [lifetimes, clocks, expiries, keys]);
  /** The notice leaves without its action taken: its onExpire runs, once. */
  const expire = useCallback((id: number) => {
    const onExpire = expiries.get(id);
    release(id);
    onExpire?.();
  }, [expiries, release]);
  const dismiss = useCallback((id: number) => {
    expire(id);
    setToasts((t) => t.filter((x) => x.id !== id));
  }, [expire]);
  /** Its action ran: whatever onExpire would have committed is the action's to decide. */
  const acted = useCallback((id: number) => {
    expiries.delete(id);
    dismiss(id);
  }, [expiries, dismiss]);
  const show = useCallback<ShowToast>(
    ({ title, tone = 'done', body, action, code, reported, signal, replace, onExpire, holdMs }) => {
      // Async feedback from a prior team never repopulates the new team's stack.
      if (scoped !== currentScope.current || signal?.aborted) return;
      // E1 (Bridge plan §4.2): every numbered toast is counted where it showed.
      if (code) {
        const failure = tone === 'error' && !reported;
        // No toast text travels: titles and bodies can name players, teams and files (D7). The code says which toast.
        chSignal({ kind: 'toast', code, outcome: failure ? 'failure' : undefined });
      }
      const replaced = replace == null ? undefined : keys.get(replace);
      if (replaced != null) dismiss(replaced);
      // The stack holds at most three notices; an evicted notice owns no future timer/listener.
      // The pill is one notice at a time: the live ones leave the stack (dismiss), not only their clocks (expire), or they hang on.
      if (pillOn) for (const old of [...lifetimes.keys()]) dismiss(old);
      if (lifetimes.size >= 3) expire(lifetimes.keys().next().value!);
      const id = nextId.current++;
      if (onExpire) expiries.set(id, onExpire);
      if (replace != null) keys.set(replace, id);
      const abort = () => dismiss(id);
      const life = lifeOf(tone, !!action, holdMs);
      const clock: ToastClock = { left: life, since: Date.now(), timer: life == null ? undefined : window.setTimeout(() => dismiss(id), life), held: false };
      clocks.set(id, clock);
      signal?.addEventListener('abort', abort, { once: true });
      lifetimes.set(id, () => {
        window.clearTimeout(clock.timer);
        signal?.removeEventListener('abort', abort);
      });
      setToasts((t) => [...t.slice(-2), { id, title, tone, body, action, code }]);
    },
    [dismiss, expire, scoped, lifetimes, clocks, expiries, keys],
  );
  const value = useMemo(() => show, [show]);
  // CH-1614: a finger on a toast stops its clock; letting go starts it again with what was left, and never less than
  // HELD_RESUME_MS, so it can be read to the end.
  const hold = useCallback((id: number) => {
    const clock = clocks.get(id);
    if (!clock || clock.held || clock.left == null) return;
    window.clearTimeout(clock.timer);
    clock.left = Math.max(0, clock.left - (Date.now() - clock.since));
    clock.held = true;
  }, [clocks]);
  const letGo = useCallback((id: number) => {
    const clock = clocks.get(id);
    if (!clock?.held || clock.left == null) return;
    clock.held = false;
    clock.left = Math.max(clock.left, HELD_RESUME_MS);
    clock.since = Date.now();
    clock.timer = window.setTimeout(() => dismiss(id), clock.left);
  }, [clocks, dismiss]);
  const clockOf = useCallback((id: number) => clocks.get(id), [clocks]);
  const host = useToastHost(toasts.length > 0);

  const stack = (
    // CH-1804: confirmations are announced politely; an error toast is role="alert", announced at once.
    <div className={'ch-toasts' + (host ? ' ch-toasts--in-dialog' : '') + (pill ? ' is-pill' : '')} aria-live="polite" data-ui="clubhouse">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} reduced={reduced} onHold={hold} onLetGo={letGo} onDismiss={dismiss} onAct={acted} clockOf={clockOf} />
        ))}
      </AnimatePresence>
    </div>
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {host ? createPortal(stack, host) : stack}
    </ToastContext.Provider>
  );
}

/**
 * One toast. CH-1604: it slides up 10px and fades in; the stack reflows (layout). CH-1614: a finger holds it (its
 * clock stops) and can throw it toward the edge the stack sits on; past 40px or on a flick it goes on at the speed
 * it was thrown and fades, otherwise it springs back. The other way it barely gives. Its action stays a button. With
 * reduced motion it doesn't follow the finger, but holding still stops its clock. With a mouse it has a Dismiss X
 * (shown on hover-capable devices, ui.css), and Esc closes it while focus is inside; focus goes back where it came from.
 */
function ToastCard({
  toast: t,
  reduced,
  onHold,
  onLetGo,
  onDismiss,
  onAct,
  clockOf,
}: {
  toast: ToastItem;
  reduced: boolean;
  onHold: (id: number) => void;
  onLetGo: (id: number) => void;
  onDismiss: (id: number) => void;
  onAct: (id: number) => void;
  clockOf: (id: number) => ToastClock | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // On its way out it takes no input: an Undo or Retry pressed twice never acts on a notice that has already gone.
  const present = useIsPresent();
  /** Where keyboard focus was before it came into the toast, to return to when the toast is closed from inside. */
  const cameFrom = useRef<HTMLElement | null>(null);
  const close = () => {
    const back = ref.current?.contains(document.activeElement) ? cameFrom.current : null;
    onDismiss(t.id);
    if (back?.isConnected) back.focus();
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return;
    // Inside an open dialog (CH-1812) Esc closes only the toast, not the dialog under it.
    e.preventDefault();
    e.stopPropagation();
    close();
  };
  // A toast holds its clock while anything keeps it in use: a finger on it, a pointer over it, or keyboard focus inside
  // it (audit A-17: an error toast's Retry expired after 8 s for keyboard and VoiceOver users, WCAG 2.2.1).
  // A hidden tab holds it too (motion audit 2026-12-03): an Undo never runs out while nobody can see it.
  const holding = useRef(new Set<HoldReason>());
  /** L3: the hairline that drains over the time left, for a toast with an action and a clock. */
  const bar = useRef<HTMLSpanElement>(null);
  const drain = useRef<Animation | null>(null);
  const clocked = !!t.action && t.tone !== 'error' && !reduced;
  /** Drains the bar from where it stands to empty over what the clock has left (the real time, the 1.5 s floor included). */
  const runBar = () => {
    const el = bar.current;
    const clock = clockOf(t.id);
    if (!clocked || !el?.animate || !clock || clock.left == null) return;
    const from = drain.current ? barScale(drain.current) : 1;
    drain.current?.cancel?.();
    drain.current = el.animate([{ transform: `scaleX(${from})` }, { transform: 'scaleX(0)' }], { duration: clock.left, easing: 'linear', fill: 'forwards' });
  };
  useEffect(() => {
    runBar();
    return () => drain.current?.cancel?.();
    // Once, as it arrives: the clock is set before the card mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const holdFor = (why: HoldReason) => {
    if (holding.current.size === 0) {
      onHold(t.id);
      drain.current?.pause?.();
    }
    holding.current.add(why);
  };
  const releaseFor = (why: HoldReason) => {
    if (!holding.current.delete(why)) return;
    if (holding.current.size === 0) {
      onLetGo(t.id);
      runBar();
    }
  };
  useEffect(() => {
    const seen = () => (document.visibilityState === 'hidden' ? holdFor('hidden') : releaseFor('hidden'));
    if (document.visibilityState === 'hidden') holdFor('hidden');
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
    // The handlers read refs only; one listener for the card's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Set as a swipe dismisses it: which way it was thrown and how fast (px per ms), read once its exit begins. */
  const thrown = useRef<{ edge: 1 | -1; speed: number; at: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.button !== 0 || e.isPrimary === false) return;
    // Paused while pressed (motion spec 15 Nov 3.4), its keys too: a finger resting on Undo keeps the window open. A key
    // press doesn't start a swipe.
    if ((e.target as Element).closest('button')) {
      holdFor('press');
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        releaseFor('press');
      };
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return;
    }
    holdFor('press');
    const pointerId = e.pointerId;
    const start = e.clientY;
    const rect = el.getBoundingClientRect();
    // Toward the screen edge the stack sits on: down at the foot of the screen, up when it drops from the top (CH-1812).
    const edge: 1 | -1 = rect.top + rect.height / 2 < window.innerHeight / 2 ? -1 : 1;
    if (typeof pointerId === 'number') el.setPointerCapture?.(pointerId);
    el.style.transition = 'none';
    let d = 0;
    let last: [number, number] = [e.timeStamp, 0];
    let speed = 0;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || reduced) return;
      const raw = (ev.clientY - start) * edge;
      // Away from its edge it barely gives (a quarter of the finger, never past 12px).
      d = raw >= 0 ? raw : -Math.min(12, -raw / 4);
      const dt = ev.timeStamp - last[0];
      if (dt > 0) speed = (d - last[1]) / dt;
      last = [ev.timeStamp, d];
      el.style.translate = `0 ${d * edge}px`;
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (el.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId);
      // As for a sheet: the speed fades with the time since the finger last moved.
      const age = Math.max(0, ev.timeStamp - last[0]);
      const fresh = age < 80 ? speed * (1 - age / 80) : 0;
      if (ev.type === 'pointerup' && (d > SWIPE_DISMISS_PX || (d > 10 && fresh > SWIPE_FLICK_PX_PER_MS))) {
        thrown.current = { edge, speed: Math.max(0, fresh), at: d };
        onDismiss(t.id);
        return;
      }
      if (d !== 0) {
        const curve = chSupportsLinear() ? chSpringCurve('smooth', { velocity: (-fresh * 1000) / d, rest: 0.5 / Math.abs(d) }) : null;
        el.style.transition = curve ? `translate ${curve.ms}ms ${curve.linear}` : 'translate var(--ch-dur-release) var(--ch-ease-out)';
      }
      el.style.translate = '';
      releaseFor('press');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const leave = {
    gone: () => {
      const throw_ = thrown.current;
      // Reduce Motion: it fades where it stands over the quick beat, not gone in a frame (OVL-08); Animations off, at once.
      if (reduced) return { opacity: 0, transition: chTween('quick', true) };
      if (!throw_ && pillOn) return { opacity: 0, transition: { duration: CH_MS.arrow / 1000 } };
      // Out over the quick beat, ease-out, 8px toward its edge as it fades (3.4, S3.7).
      if (!throw_) return { opacity: 0, transform: 'translateY(8px)', transition: chTween('quick') };
      // On from where the finger let go, at the speed it was thrown, for another 48px as it fades. The travel is the
      // compositor's (Web Animations on `translate`, where the finger left it), not a per-frame `y` on the main thread
      // (OVL-08); Motion only fades it, and the layout reflow keeps the transform.
      const out = chThrownExit(throw_.speed, 48);
      const el = ref.current;
      if (el?.animate) {
        const from = (throw_.at + out.lead) * throw_.edge;
        const to = (throw_.at + 48) * throw_.edge;
        el.animate([{ translate: `0 ${from}px` }, { translate: `0 ${to}px` }], chSupportsLinear() ? { duration: out.ms, easing: out.linear, fill: 'forwards' } : { duration: CH_DUR.release * 1000, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      }
      return { opacity: 0, transition: { opacity: { duration: CH_DUR.quick } } };
    },
  };
  return (
    <m.div data-ctl="CTL-P000-050"
      ref={ref}
      layout={!reduced}
      className={'ch-toast' + (t.tone === 'error' ? ' ch-toast--error' : '')}
      role={t.tone === 'error' ? 'alert' : 'status'}
      data-ch-code={t.code}
      inert={!present}
      // CH-1604: it fades in here and rises 8px by CSS (`ch-toast-in`, ui.css; 260ms on the sheet curve, 3.4), on the
      // compositor; Motion keeps the stack's reflow (layout), which owns this element's transform.
      // Reduce Motion: it fades in where it stands over the quick beat (180 ms), never a cut; Animations off, at once.
      initial={reduced ? { opacity: 0 } : pillOn ? { opacity: 0, y: -8, scale: 0.96 } : { opacity: 0 }}
      animate={pillOn ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1 }}
      variants={leave}
      exit="gone"
      // CH-1604: a toast rises 8px and fades in over the base beat; the stack reflows (layout).
      // The pill arrives over the quick beat, ease-out, from 0.96: not the overshooting pop spring (OVL-08).
      transition={pillOn && !reduced ? chTween('quick') : chTween('base', reduced)}
      onPointerDown={onPointerDown}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') holdFor('hover'); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') releaseFor('hover'); }}
      onFocus={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) cameFrom.current = e.relatedTarget instanceof HTMLElement ? e.relatedTarget : null;
        holdFor('focus');
      }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) releaseFor('focus'); }}
      onKeyDown={onKeyDown}
    >
      <Icon icon={t.tone === 'error' ? CircleAlert : CircleCheck} size={16} className="ch-toast__icon" />
      <span className="ch-toast__txt">
        <span>{t.title}</span>
        {t.body && <span className="ch-toast__body">{t.body}</span>}
      </span>
      {t.action && (
        <button data-ctl="CTL-P000-051"
          type="button"
          className="ch-toast__action"
          onClick={() => {
            // E1: a Try again pressed on a numbered toast is a retry of what it reported.
            if (t.code && /try again/i.test(t.action?.label ?? '')) chSignal({ kind: 'toast', code: t.code, outcome: 'retry' });
            t.action?.run();
            onAct(t.id);
          }}
        >
          {t.action.label}
        </button>
      )}
      {clocked && <span ref={bar} className="ch-toast__clock" aria-hidden="true" />}
      <Tooltip label="Dismiss notification">
        <button data-ctl="CTL-P000-052" type="button" className="ch-toast__close" aria-label="Dismiss notification" onClick={close}>
          <Icon icon={X} size={14} />
        </button>
      </Tooltip>
    </m.div>
  );
}
