/**
 * MO-6 (owner pick, 2026-12-03): the player's to-par plate on the qualifier's list card travels into 'You vs the line' as
 * the qualifier's page pushes in, on the push's own 520 ms and the iOS curve (lib/share-morph.ts, E-6). The two plates
 * share one key per qualifier; the ghost carries the plate's figure and its ground, never a digit roll's columns; with
 * no figure (no rounds in) or the tie rule unread, nothing is marked and the push plays alone.
 */
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureShare, endShare, flyShare, forgetShare } from '../../../lib/share-morph';
import { ToParPlate, ViewerLineCard, viewerStandingShare } from '../parts';

type Fake = { keyframes: Keyframe[]; options: KeyframeAnimationOptions };
let anims: Fake[] = [];
const IOS = 'cubic-bezier(0.32, 0.72, 0, 1)';
const rect = (left: number, top: number, width: number, height: number) => () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

beforeEach(() => {
  anims = [];
  HTMLElement.prototype.animate = vi.fn(function (keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    anims.push({ keyframes, options });
    return { cancel: vi.fn(), finished: new Promise(() => {}) } as unknown as Animation;
  }) as unknown as HTMLElement['animate'];
});
afterEach(() => {
  endShare();
  forgetShare();
  document.body.innerHTML = '';
});

// The brief's board: four qualify on score, five travel; the viewer is second on E.
const ROWS = ['a', 'me', 'c', 'd', 'e', 'f', 'g'].map((playerId, i) => ({
  playerId,
  name: playerId,
  position: i + 1,
  tied: false,
  toPar: [-3, 0, 4, 5, 7, 10, 12][i]!,
  total: 144 + i,
  played: 2,
  state: i < 4 ? 'qualifying' : i < 5 ? 'bubble' : null,
})) as never;

describe('the standing carries from the list card into You vs the line', () => {
  it('both plates share the qualifier’s key and say their figure plainly', () => {
    const key = viewerStandingShare('q1');
    const { container } = render(<ToParPlate value={0} size="card" roll share={key} />);
    const plate = container.querySelector<HTMLElement>('.ch-qf-plate')!;
    expect(plate.dataset.chShare).toBe('qf-standing-q1');
    expect(plate.dataset.chShareText).toBe('E');
    const page = render(<ViewerLineCard board={{ rows: ROWS, topScore: 4, squad: 5 }} viewerId="me" numRounds={3} selection="open" share={key} />);
    expect(page.container.querySelector<HTMLElement>('.ch-qf-you-line .ch-qf-plate')!.dataset.chShare).toBe('qf-standing-q1');
  });

  it('nothing is marked without a figure, or without a key (the tie rule unread)', () => {
    const { container, rerender } = render(<ToParPlate value={null} size="card" roll share={viewerStandingShare('q1')} />);
    expect(container.querySelector('[data-ch-share]')).toBeNull();
    rerender(<ToParPlate value={-1} size="card" roll share={null} />);
    expect(container.querySelector('[data-ch-share]')).toBeNull();
  });

  it('the plate travels over the push’s 520 ms on the iOS curve, transform and opacity only, its ground with it', () => {
    const key = viewerStandingShare('q1');
    const list = document.createElement('div');
    document.body.appendChild(list);
    render(
      <a id="card" href="/golf/dashboard/qualifiers/q1">
        <ToParPlate value={0} size="card" roll share={key} />
      </a>,
      { container: list },
    );
    const content = document.createElement('div');
    content.id = 'ch-content';
    document.body.appendChild(content);
    render(<ViewerLineCard board={{ rows: ROWS, topScore: 4, squad: 5 }} viewerId="me" numRounds={3} selection="open" share={key} />, { container: content });
    list.querySelector<HTMLElement>('.ch-qf-plate')!.getBoundingClientRect = rect(115, 178, 34, 26);
    content.querySelector<HTMLElement>('.ch-qf-plate')!.getBoundingClientRect = rect(390 + 95, 208, 34, 26);
    captureShare(document.getElementById('card')!);
    flyShare(content, null, { duration: 520, easing: IOS }, 390);
    expect(anims).toHaveLength(2);
    for (const a of anims) expect(a.options).toMatchObject({ duration: 520, easing: IOS });
    expect(anims[0]!.keyframes.at(-1)!.transform).toBe('translate(-20px, 30px) scale(1)');
    expect(new Set(anims.flatMap((a) => a.keyframes.flatMap((k) => Object.keys(k))))).toEqual(new Set(['transform', 'opacity']));
    const ghosts = [...document.querySelectorAll<HTMLElement>('.ch-share-host span')];
    expect(ghosts.map((g) => g.textContent)).toEqual(['E', 'E']);
    expect(ghosts[0]!.style.boxSizing).toBe('border-box');
  });
});
