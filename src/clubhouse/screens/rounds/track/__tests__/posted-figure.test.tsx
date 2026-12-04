import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../../../__tests__/dialog-polyfill';
import { SubmitOverlay } from '../round-sheets';

/**
 * MO-1 (owner pick, 2026-12-03): Round posted shows the round's figure as its own (strokes and to par, never counted up),
 * faded in with a 4 px rise once the ring has closed; the strokes are the figure that carries into the review's hero
 * (`data-ch-share="round-score"`). The figure is drawn for the eye; the whole sentence is what the status reads. View
 * round review opens the review through the runtime's one push; a modified click stays a plain link.
 */
afterEach(() => cleanup());
const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/rounds-track.css'), 'utf8');
const done = (over: Partial<Parameters<typeof SubmitOverlay>[0]> = {}) =>
  render(<SubmitOverlay state="done" course="Finley GC" shots={71} coach="Coach Reyes" score={{ strokes: 74, toPar: 2 }} reviewHref="/r" error={null} onRetry={() => {}} {...over} />);

describe('MO-1: Round posted’s figure', () => {
  it('the strokes carry, the figure is hidden from VoiceOver, the sentence is read whole', () => {
    done();
    const fig = document.querySelector<HTMLElement>('.ch-rt-subm__fig')!;
    expect(fig.getAttribute('aria-hidden')).toBe('true');
    expect(fig.querySelector('[data-ch-share="round-score"]')!.textContent).toBe('74');
    expect(fig.querySelector('em')!.textContent).toBe('+2');
    expect(screen.getByRole('status')).toHaveTextContent('Your 74 (+2) at Finley GC is posted. Coach Reyes can see it now.');
  });

  it('no score: no figure, nothing carries, the sentence as before', () => {
    done({ score: null });
    expect(document.querySelector('.ch-rt-subm__fig, [data-ch-share]')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Your round at Finley GC is posted.');
  });

  it('the figure rises 4 px over the base beat on the iOS curve once the ring has closed; Reduce Motion fades it over the quick beat', () => {
    expect(css).toMatch(/\.ch-rt-subm__fig \{\s*--ch-arrive-t: translateY\(4px\);\s*animation: ch-arrive var\(--ch-dur-base\) var\(--ch-ease-ios\) var\(--ch-dur-quick\) both;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.ch-rt-subm__fig \{\s*animation: ch-in var\(--ch-dur-quick\) var\(--ch-ease-out\) both;/);
  });

  it('View round review opens through the runtime’s push; a modified click is a plain link', () => {
    const onOpenReview = vi.fn();
    done({ onOpenReview });
    const link = screen.getByRole('link', { name: /View round review/ });
    expect(fireEvent.click(link)).toBe(false);
    expect(onOpenReview).toHaveBeenCalledTimes(1);
    expect(fireEvent.click(link, { metaKey: true })).toBe(true);
    expect(onOpenReview).toHaveBeenCalledTimes(1);
  });
});
