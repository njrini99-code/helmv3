// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../SceneMount', () => ({ SceneMount: () => <div data-testid="scene" /> }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }) }));

import { GateError } from '../GateError';
import { WelcomeStage } from '../WelcomeStage';

const gate = () => document.querySelector('.ch-au-form[role="alert"]') as HTMLElement;
const props = { kind: 'unknown' as const, isRetrying: false, retryCount: 0, onRetry: () => {}, homePath: '/golf', route: '/golf/welcome' };

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('a crash under the welcome (the stage is the segment layout, so it stays mounted)', () => {
  it('draws the gate on the body, clear of the stage and its welcome phase', () => {
    const { container } = render(
      <WelcomeStage>
        <GateError {...props} />
      </WelcomeStage>,
    );
    const alert = gate();
    expect(alert).not.toBeNull();
    expect(container.contains(alert)).toBe(false);
    expect(alert.closest('.ch-au--welcome')).toBeNull();
    expect(document.body.contains(alert)).toBe(true);
  });

  it('elsewhere, draws the gate where the boundary is', () => {
    const { container } = render(<GateError {...props} />);
    expect(gate()).not.toBeNull();
    expect(container.contains(gate())).toBe(true);
  });
});
