import { act, cleanup, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));

const slide = vi.hoisted(() => vi.fn());
vi.mock('../../../lib/slide-plate', () => ({ useSlidePlate: slide }));

import { ToastProvider } from '../../../ui/Toast';
import { ReplyChoices } from '../parts';
import type { ChHubRsvp } from '../../../data/hub';

afterEach(() => {
  cleanup();
  slide.mockClear();
});

const r = { id: 'e1', title: 'Team dinner' } as unknown as ChHubRsvp;
const view = (mine: 'accepted' | 'tentative' | 'declined' | 'pending') => (
  <LazyMotion features={domAnimation}>
    <ToastProvider>
      <ReplyChoices r={r} mine={mine} pending={false} onReply={vi.fn(async () => ({ success: true }) as never)} />
    </ToastProvider>
  </LazyMotion>
);

const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/hub.css'), 'utf8');

/** L2 (motion audit 2026-12-03): the Hub's RSVP choice slides one plate between answers, and a task's tick fades in. */
describe('the RSVP plate', () => {
  it('only the chosen answer holds the plate, and the plate is what slides (base beat, iOS curve)', () => {
    const { rerender } = render(view('accepted'));
    const checked = () => screen.getAllByRole('radio').filter((b) => b.getAttribute('aria-checked') === 'true');
    expect(checked()).toHaveLength(1);
    expect(checked()[0]!.querySelector('.ch-hb-rsvp__plate')).not.toBeNull();
    expect(document.querySelectorAll('.ch-hb-rsvp__plate')).toHaveLength(1);
    act(() => void rerender(view('tentative')));
    expect(checked()[0]!.textContent).toMatch(/maybe/i);
    expect(document.querySelectorAll('.ch-hb-rsvp__plate')).toHaveLength(1);
    const [, selector, key, opts] = slide.mock.calls.at(-1)!;
    expect(selector).toBe('[aria-checked="true"] > .ch-hb-rsvp__plate');
    expect(key).toBe('tentative');
    expect(opts).toMatchObject({ tween: 'thumb' });
  });

  it('the fill is the plate, not the key: the chosen key paints no background of its own', () => {
    const rule = /\.ch-hb-rsvp__a button\[aria-checked='true'\] \{([^}]*)\}/.exec(css)![1]!;
    expect(rule).not.toMatch(/background/);
    expect(css).toMatch(/\.ch-hb-rsvp__plate \{[^}]*background: var\(--ch-green-fill-700\)/);
  });
});

describe('the task tick', () => {
  it('fades and scales in on opacity and scale only, and Reduce Motion drops the scale', () => {
    expect(css).toMatch(/\.ch-hb-check::before \{[^}]*opacity: 0;[^}]*scale: 0\.6;[^}]*transition:\s*opacity var\(--ch-dur-quick\) var\(--ch-ease-out\),\s*scale var\(--ch-dur-base\) var\(--ch-ease-ios\);/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.ch-hb-check::before \{\s*scale: 1;/);
  });
});
