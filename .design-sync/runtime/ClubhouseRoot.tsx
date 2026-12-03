// Design-sync runtime wrapper: not part of the app. It gives a design built
// with the Clubhouse components the two things the app's shell normally
// provides: the `[data-ui='clubhouse']` root that scopes every --ch-* token,
// a Next.js app-router context so `next/link` renders outside Next, and the
// toast host, so useToast() shows its toasts as it does in the app, and Motion's
// features (the frame's LazyMotion, ClubhouseFrame.tsx), without which every `m`
// element (menus, toasts, sheets) stays at its initial state, often invisible. The
// app loads them in a chunk after first paint; one bundle has no chunks, so domMax
// goes in directly.
import './process-shim';
import * as React from 'react';
import './clubhouse.css';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { LazyMotion, MotionGlobalConfig, domMax } from 'motion/react';
import { ToastProvider } from '../../src/clubhouse/ui/Toast';

// Under browser automation (the sync's render check and capture, which freeze the
// clock) Motion's entrances never finish, so menus and toasts stay invisible. Skip
// animations there only; a design opened by a person keeps the system's motion.
if (typeof navigator !== 'undefined' && navigator.webdriver) MotionGlobalConfig.skipAnimations = true;

const noop = () => {};
const router = { prefetch: noop, push: noop, replace: noop, back: noop, forward: noop, refresh: noop, hmrRefresh: noop };

export interface ClubhouseRootProps {
  /** Page content built from Clubhouse components. */
  children?: React.ReactNode;
  /** `light` (default) or `dark`. Dark sets `data-fw-theme="dark"` on <html>, which the tokens read. */
  theme?: 'light' | 'dark';
  /** Paint the Clubhouse page (the linen and its ivory light) behind the children. Default true. */
  page?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/** The root every Clubhouse design sits in: tokens, fonts, the page paint, motion, the toast host and a router for links. Wrap the whole design in it once. */
export function ClubhouseRoot({ children, theme = 'light', page = true, className, style }: ClubhouseRootProps) {
  React.useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') html.setAttribute('data-fw-theme', 'dark');
    else html.removeAttribute('data-fw-theme');
  }, [theme]);
  return (
    <AppRouterContext.Provider value={router as never}>
      <div data-ui="clubhouse" className={['ch-root', page ? 'ch-ds-page' : '', className].filter(Boolean).join(' ')} style={style}>
        <LazyMotion features={domMax} strict>
          <ToastProvider>{children}</ToastProvider>
        </LazyMotion>
      </div>
    </AppRouterContext.Provider>
  );
}
