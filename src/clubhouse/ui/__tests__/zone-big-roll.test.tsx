import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/reduced-motion', () => ({ useChReducedMotion: () => false }));

import { ZoneBig } from '../Zone';

/** W12 (motion audit 2026-12-03): the desktop zone's big reading rolls only when its caller names it a hero figure. */
const animate = vi.fn((..._args: unknown[]) => ({ cancel: vi.fn() }) as unknown as Animation);

beforeEach(() => {
  animate.mockClear();
  Object.assign(HTMLElement.prototype, { animate, getAnimations: () => [] });
});
afterEach(() => {
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
});

describe('ZoneBig', () => {
  it('rolls a changed figure with roll, and reads the new figure', () => {
    const { container, rerender } = render(<ZoneBig value="+1.2" roll />);
    expect(container.textContent).toBe('+1.2');
    rerender(<ZoneBig value="+1.8" roll />);
    expect(container.querySelector('.ch-digitroll')).not.toBeNull();
    expect(animate).toHaveBeenCalled();
  });

  it('without roll a new value shows at once', () => {
    const { container, rerender } = render(<ZoneBig value="+1.2" />);
    rerender(<ZoneBig value="+1.8" />);
    expect(container.textContent).toBe('+1.8');
    expect(container.querySelector('.ch-digitroll')).toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });
});
