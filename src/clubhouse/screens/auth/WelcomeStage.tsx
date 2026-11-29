'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { CH_RAIL_COOKIE } from '../../lib/rail-cookie';
import { AuthFrame } from './AuthFrame';
import { SceneMount } from './SceneMount';

/** How the welcome hands over: the course folds into the dashboard's canvas, or (reduced motion, or a destination that is not the dashboard) it just fades. */
export type Handoff = 'fold' | 'fade';

interface Stage {
  begin: (handoff: Handoff) => void;
}
const StageContext = createContext<Stage | null>(null);

export function useWelcomeStage(): Stage {
  return useContext(StageContext) ?? { begin: () => {} };
}

/** Whether this is drawn inside the welcome's stage: the segment's layout, which stays mounted around its error boundary. */
export function useOnWelcomeStage(): boolean {
  return useContext(StageContext) !== null;
}

/**
 * The welcome's frame: the green border, the course filling it and the paper it
 * folds to. It is drawn by the route straight away and stays mounted while the
 * greeting is read from the database and streams in as `children`, so the course
 * never restarts (the camera, the ball) when the text arrives, and the page is
 * never empty while it waits.
 */
export function WelcomeStage({ children }: { children?: ReactNode }) {
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  // Read when the hand-off begins, never on the server or in the hydration pass: the dashboard draws its sidebar folded to
  // the rail when this browser last folded it (RailToggle), and the fold has to stop where that canvas starts, as the
  // curtain does (lib/handoff.ts). It stopped at the full sidebar's edge and the canvas then jumped 176px left.
  const [rail, setRail] = useState(false);
  const stage = useMemo<Stage>(
    () => ({
      begin: (next) => {
        setRail(document.cookie.split('; ').includes(`${CH_RAIL_COOKIE}=1`));
        setHandoff(next);
      },
    }),
    [],
  );
  return (
    <StageContext.Provider value={stage}>
      <AuthFrame screen="welcome" phase={handoff ? 'leaving' : 'welcome'} rail={rail}>
        <div className="ch-au-photo" aria-hidden="true" data-ch-code="CH-15401" data-fold={handoff === 'fold' ? '' : undefined}>
          <SceneMount camera={handoff === 'fold' ? 'leave' : 'push'} play />
          <div className="ch-au-paper" />
        </div>
        {/* Desk: the sidebar's green sliding in over the course to the canvas's edge (auth.css, the fold). */}
        <div className="ch-au-fold" aria-hidden="true" />
        {/* The phone's hand-off (design/handoff/auth, Sign in - Mobile): the green collapses to the dashboard's bar while
            the parchment sheet rises from the foot to meet it, so the dashboard opens on its own frame. */}
        <div className="ch-au-hero" aria-hidden="true" />
        <div className="ch-au-rise" aria-hidden="true" />
        {children}
      </AuthFrame>
    </StageContext.Provider>
  );
}
