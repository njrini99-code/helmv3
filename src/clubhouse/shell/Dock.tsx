'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ChevronRight, Flag, X } from 'lucide-react';
import { createContext, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ChRoundInProgress } from '../data/shell';
import { formatToPar } from '../lib/format';
import { useChPhone } from '../lib/use-phone';
import { Icon } from '../ui/Icon';
import { rebuiltHref } from './nav';
import { usePhoneChromeState } from './phone-chrome';
import { whenIdle } from './use-prefetch-tabs';

/** The X's question, in its own chunk with the scorecard's styles, so neither comes with the first paint (DiscardRoundModal.tsx). */
const DiscardRoundModal = dynamic(() => import('./DiscardRoundModal').then((m) => m.DiscardRoundModal), { ssr: false });

/**
 * The phone's dock: the band just above the tab bar, within the thumb's reach (owner, 2026-10-08).
 *
 *   <ThumbDock label="…">…</ThumbDock>   a page mounts its primary controls here on a phone (a window switch, a
 *                                        search). On desktop it renders nothing: the page keeps them in place.
 *   Resume round                         the shell's accessory while the player has a round in progress (P001-C1):
 *                                        one tap goes back to the shot screen. The in-app twin of a Live Activity.
 *
 * The dock hides with the tab bar (a pushed screen, a full-page form) and while the keyboard is up, and the canvas
 * grows by its height (`--ch-dock-h`) so the last row of a page still clears it.
 */
interface DockCtx {
  slot: HTMLElement | null;
  setSlot: (el: HTMLElement | null) => void;
  pages: number;
  setPages: (fn: (n: number) => number) => void;
}

const Dock = createContext<DockCtx>({ slot: null, setSlot: () => {}, pages: 0, setPages: () => {} });

export function DockProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [pages, setPages] = useState(0);
  return <Dock.Provider value={{ slot, setSlot, pages, setPages }}>{children}</Dock.Provider>;
}

/** A page's primary controls, lowered into the thumb dock on a phone. Renders nothing on desktop. */
export function ThumbDock({ label, children }: { /** Names the group for VoiceOver ("Calendar view"). */ label: string; children: ReactNode }) {
  const { slot, setPages } = useContext(Dock);
  const phone = useChPhone();
  useLayoutEffect(() => {
    if (!phone) return;
    setPages((n) => n + 1);
    return () => setPages((n) => n - 1);
  }, [phone, setPages]);
  if (!phone || !slot) return null;
  return createPortal(
    <div className="ch-dock__page" role="group" aria-label={label}>
      {children}
    </div>,
    slot,
  );
}

/** Routes where the round itself is on screen, so the accessory would point at the page the player is already on. */
const ROUND_SCREENS = /^\/golf\/dashboard\/rounds\/(continue|new)(\/|$)/;

export function resumeRoundHref(round: ChRoundInProgress): string | null {
  return rebuiltHref(`/golf/dashboard/rounds/continue/${round.id}`, 'player');
}

export function resumeRoundLabel(round: ChRoundInProgress): string {
  if (!round.hole) return round.course;
  // P-6: the score so far rides with the hole ("Oakmont CC · Hole 12 · −2"); nothing scored yet, no figure.
  return `${round.course} · Hole ${round.hole}${round.toPar != null ? ` · ${formatToPar(round.toPar)}` : ''}`;
}

/** The shell's dock, above the phone tab bar: the page's controls, then the Resume round accessory. */
export function PhoneDock({ round, pathname }: { round: ChRoundInProgress | null; pathname: string }) {
  const { setSlot, pages } = useContext(Dock);
  const { immersive, noTabs, dockKept } = usePhoneChromeState();
  const ref = useRef<HTMLDivElement>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  // The discard question mounts once the page has loaded and the thread is idle, or on the first touch of the X, so
  // it is in place before it is asked and never part of the first paint.
  const [discardMounted, setDiscardMounted] = useState(false);
  const discardable = !!round?.playerId;
  const href = round && !ROUND_SCREENS.test(pathname) ? resumeRoundHref(round) : null;
  // A push that is not immersive keeps the Resume round accessory (never an empty dock): PhoneScreen, shell-gestures.md.
  const shown = (!immersive && !noTabs && (pages > 0 || !!href)) || (dockKept && !noTabs && !!href);

  useEffect(() => {
    if (!discardable || discardMounted) return;
    let cancelIdle = () => {};
    const arm = () => {
      cancelIdle = whenIdle(() => setDiscardMounted(true), 3000);
    };
    if (document.readyState === 'complete') arm();
    else window.addEventListener('load', arm, { once: true });
    return () => {
      window.removeEventListener('load', arm);
      cancelIdle();
    };
  }, [discardable, discardMounted]);

  // The canvas grows by the dock's height (the spacer in ClubhouseFrame reads it), so nothing ends up under it.
  useEffect(() => {
    const el = ref.current;
    const root = el?.closest<HTMLElement>('.ch-root');
    if (!el || !root) return;
    const write = () => root.style.setProperty('--ch-dock-h', shown ? `${Math.ceil(el.offsetHeight)}px` : '0px');
    write();
    if (!shown || typeof ResizeObserver === 'undefined') return () => root.style.removeProperty('--ch-dock-h');
    const ro = new ResizeObserver(write);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--ch-dock-h');
    };
  }, [shown]);

  return (
    // A landmark (MAC-20): the page's thumb actions and the resume card sit outside the page's main, fixed over it.
    <div ref={ref} className="ch-dock" data-ch-code="CH-1820" role="region" aria-label="Actions" hidden={!shown}>
      <div ref={setSlot} className="ch-dock__slot" />
      {href && round && (
        <div className="ch-resume">
          <Link data-ctl="CTL-P001-022"
            href={href}
            className="ch-resume__link"
            data-ch-code="CH-1821"
            aria-label={`Resume round, ${resumeRoundLabel(round)}`}
          >
            <span className="ch-resume__ic" aria-hidden="true">
              <Icon icon={Flag} size={15} />
            </span>
            <span className="ch-resume__t">
              <b>Round in progress</b>
              <span className="ch-resume__m">{resumeRoundLabel(round)}</span>
            </span>
            <span className="ch-resume__go" aria-hidden="true">
              Resume
              <Icon icon={ChevronRight} size={15} />
            </span>
          </Link>
          {round.playerId && (
            <button data-ctl="CTL-P001-023"
              type="button"
              className="ch-resume__x"
              data-ch-code="CH-1823"
              aria-label={`Discard round, ${resumeRoundLabel(round)}`}
              onPointerDown={() => setDiscardMounted(true)}
              onFocus={() => setDiscardMounted(true)}
              // Silent: it only asks (the haptic map, motion audit 2026-12-03, B7); the confirmed discard is what marks.
              onClick={() => {
                setDiscardMounted(true);
                setDiscardOpen(true);
              }}
            >
              <Icon icon={X} size={16} />
            </button>
          )}
        </div>
      )}
      {round?.playerId && discardMounted && (
        <Suspense fallback={null}>
          <DiscardRoundModal roundId={round.id} playerId={round.playerId} label={resumeRoundLabel(round)} open={discardOpen} onClose={() => setDiscardOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

/** Desktop: the sidebar's card slot while a round is open ("Round in progress · Resume"),  */
export function ResumeRoundCard({ round }: { round: ChRoundInProgress }) {
  const href = resumeRoundHref(round);
  if (!href) return null;
  return (
    <Link data-ctl="CTL-P001-024" href={href} className="ch-next ch-next--round" data-ch-code="CH-1822" aria-label={`Resume round, ${resumeRoundLabel(round)}`}>
      <span className="ch-next__k">
        <span>Round in progress</span>
        <span>Resume</span>
      </span>
      <span className="ch-next__t">{round.course}</span>
      {round.hole && (
        <span className="ch-next__m ch-num">
          Hole {round.hole}
          {round.toPar != null && ` · ${formatToPar(round.toPar)}`}
        </span>
      )}
    </Link>
  );
}
