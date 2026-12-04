/**
 * MO-5 (owner pick, 2026-12-03): when a re-read moves a player across a line, the rank chip says what it means: 'In on
 * score' or 'Below the top-score line' in the gain or loss tone, 'In the travel five' or 'Below the travel cut' for the
 * travel cut, 'Tied at the line' for a tie the coach decides (Q5), and nothing once the squad is confirmed (Q9). The
 * crossing row's tint shows at once, holds the reveal beat and fades on it, opacity only.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lineCrossing, squadWord } from '../rank-slide';
import { CrossWash, RankChip } from '../RankChip';

// The brief's board: squad 5, one pick, so four qualify on score (indexes 0..3) and five travel (0..4).
const LINES = { topScore: 4, squad: 5, state: null, confirmed: false };

describe('lineCrossing', () => {
  it('Eli climbs from fifth (index 4) to third: In on score, the gain', () => {
    expect(lineCrossing({ ...LINES, index: 2, by: 2 })).toEqual({ words: 'In on score', tone: 'gain' });
  });

  it('Ava drops from fourth to fifth: below the top-score line, the loss', () => {
    expect(lineCrossing({ ...LINES, index: 4, by: -1 })).toEqual({ words: 'Below the top-score line', tone: 'loss' });
  });

  it('Jonah moves from third to fourth without crossing: no words, the bare chip', () => {
    expect(lineCrossing({ ...LINES, index: 3, by: -1 })).toBeNull();
  });

  it('the travel cut is named the same way, its size in words', () => {
    expect(lineCrossing({ ...LINES, index: 4, by: 2 })).toEqual({ words: 'In the travel five', tone: 'gain' });
    expect(lineCrossing({ ...LINES, index: 5, by: -1 })).toEqual({ words: 'Below the travel cut', tone: 'loss' });
    expect(squadWord(5)).toBe('five');
    expect(squadWord(14)).toBe('14');
  });

  it('a climb over both lines names the higher one; a drop under both names the one that costs the trip', () => {
    expect(lineCrossing({ ...LINES, index: 1, by: 5 })).toEqual({ words: 'In on score', tone: 'gain' });
    expect(lineCrossing({ ...LINES, index: 6, by: -5 })).toEqual({ words: 'Below the travel cut', tone: 'loss' });
  });

  it('a move into a tie at the cut says Tied at the line, never In (Q5)', () => {
    expect(lineCrossing({ ...LINES, index: 3, by: 3, state: 'tie' })).toEqual({ words: 'Tied at the line', tone: 'tie' });
  });

  it('after the squad is confirmed a crossing claims nothing (Q9)', () => {
    expect(lineCrossing({ ...LINES, index: 2, by: 2, confirmed: true })).toBeNull();
  });

  it('one line when the squad has no picks; no score line at all when every place is a pick', () => {
    expect(lineCrossing({ topScore: 5, squad: 5, state: null, confirmed: false, index: 4, by: 1 })).toEqual({ words: 'In on score', tone: 'gain' });
    expect(lineCrossing({ topScore: 0, squad: 5, state: null, confirmed: false, index: 4, by: 1 })).toEqual({ words: 'In the travel five', tone: 'gain' });
    expect(lineCrossing({ topScore: 0, squad: 5, state: 'tie', confirmed: false, index: 4, by: 1 })).toEqual({ words: 'In the travel five', tone: 'gain' });
  });
});

describe('the chip and the wash', () => {
  it('a crossing chip carries its words in its tone; a plain mover keeps the bare chip', () => {
    const { container, rerender } = render(<RankChip by={2} crossing={{ words: 'In on score', tone: 'gain' }} />);
    const chip = container.querySelector('.ch-qf-rankchip')!;
    expect(chip.className).toContain('is-gain');
    expect(chip.textContent).toBe('2 · In on score');
    rerender(<RankChip by={-1} crossing={{ words: 'Below the top-score line', tone: 'loss' }} />);
    expect(container.querySelector('.ch-qf-rankchip')!.className).toContain('is-loss');
    rerender(<RankChip by={3} crossing={{ words: 'Tied at the line', tone: 'tie' }} />);
    expect(container.querySelector('.ch-qf-rankchip')!.className).toContain('is-tie');
    rerender(<RankChip by={-1} />);
    expect(container.querySelector('.ch-qf-rankchip')!.textContent).toBe('1');
    expect(container.querySelector('.ch-qf-rankchip__says')).toBeNull();
  });

  it('the wash is hidden from assistive tech and holds the reveal beat, then fades on it, opacity only', () => {
    const { container } = render(<CrossWash tone="loss" />);
    const wash = container.querySelector('.ch-qf-crosswash')!;
    expect(wash.getAttribute('aria-hidden')).toBe('true');
    expect(wash.className).toContain('is-loss');
    const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/qualifiers.css'), 'utf8');
    let animation = '';
    postcss.parse(css).walkRules('.ch-qf-crosswash', (r) => r.walkDecls('animation', (d) => void (animation = d.value)));
    expect(animation).toBe('ch-out var(--ch-dur-reveal) var(--ch-ease-out) var(--ch-dur-reveal) both');
    const motion = readFileSync(join(process.cwd(), 'src/clubhouse/styles/motion.css'), 'utf8');
    const props: string[] = [];
    postcss.parse(motion).walkAtRules('keyframes', (k) => {
      if (k.params === 'ch-out') k.walkDecls((d) => void props.push(d.prop));
    });
    expect(props).toEqual(['opacity']);
  });
});
