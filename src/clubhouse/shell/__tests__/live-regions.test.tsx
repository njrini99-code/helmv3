import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Article XVII (component behaviour audit, 3 Dec 2026), live announcements. Reference: MDN ARIA live regions (a region
 * that is on the page before its words change is the one that is reliably read; one polite region per kind of message;
 * `role="log"` for a conversation). Matrix rows L1-L5.
 */

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn() }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: true, updatePreferences: vi.fn() }) }));

import { OfflineBanner } from '../OfflineBanner';
import { PhoneChromeProvider } from '../phone-chrome';

const LIVE = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';
const source = (p: string) => readFileSync(join(process.cwd(), 'src/clubhouse', p), 'utf8');
const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });

afterEach(() => {
  setOnline(true);
  cleanup();
});

describe('the offline banner (L1-L2)', () => {
  it('L1 its live region is on the page before the connection drops, so the change is read; going offline fills it', () => {
    render(
      <LazyMotion features={domAnimation}>
        <PhoneChromeProvider>
          <OfflineBanner />
        </PhoneChromeProvider>
      </LazyMotion>,
    );
    const before = document.querySelectorAll(LIVE);
    expect(before).toHaveLength(1);
    expect(before[0]!.textContent).toBe('');
    setOnline(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    const after = document.querySelectorAll(LIVE);
    expect(after).toHaveLength(1);
    expect(after[0]).toBe(before[0]);
    expect(after[0]!.textContent).toMatch(/You’re offline/);
  });

  it('L2 it says it once: the drawn banner is not a second region', () => {
    render(
      <LazyMotion features={domAnimation}>
        <PhoneChromeProvider>
          <OfflineBanner />
        </PhoneChromeProvider>
      </LazyMotion>,
    );
    setOnline(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    const said = Array.from(document.querySelectorAll(LIVE)).filter((r) => /You’re offline/.test(r.textContent ?? ''));
    expect(said).toHaveLength(1);
  });
});

describe('conversations and other regions (L3-L5)', () => {
  it('L3 a Messages thread announces arrivals through one hidden log, and the scroller itself is not live', () => {
    const scroller = source('screens/messages/thread/ThreadScroller.tsx');
    expect(scroller.match(/role="log"/g)).toHaveLength(1);
    expect(scroller).toMatch(/className="ch-sr-only" role="log"/);
    expect(scroller).not.toMatch(/aria-live=/);
  });

  it('L4 the quick chat says a landed answer through one status line, not every streamed word', () => {
    const thread = source('shell/quick-chat/QuickChatThread.tsx');
    expect(thread.match(/role="status"/g)).toHaveLength(1);
    expect(thread).not.toMatch(/aria-live="(polite|assertive)"/);
  });

  it('L5 a pending link says "Loading" once, through one status', () => {
    const pending = source('shell/LinkPending.tsx');
    expect(pending.match(/role="status"/g)).toHaveLength(1);
  });
});
