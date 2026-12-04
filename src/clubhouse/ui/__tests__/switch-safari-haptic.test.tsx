import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let native = false;
let enabled = true;
vi.mock('@/lib/utils/capacitor', () => ({ isNativeApp: () => native }));
vi.mock('@/lib/utils/haptics-pref', () => ({ areHapticsEnabled: () => enabled }));
vi.mock('../../lib/haptics', () => ({ haptic: vi.fn() }));

import { Switch } from '../Switch';

/**
 * NA-8 (owner pick, 3 Dec 2026): in iPhone Safari the switch's input takes WebKit's `switch` attribute, so iOS plays its
 * own selection haptic as it changes. Never in the app (the Capacitor tick fires there; two would be felt), never with
 * the person's Haptics setting off, and the drawn track stays (appearance: none).
 */
const mount = () => render(<Switch checked={false} onChange={() => {}} label="Show animations" />);

beforeEach(() => {
  native = false;
  enabled = true;
});
afterEach(cleanup);

describe('Switch in Safari (NA-8)', () => {
  it('takes the switch attribute on the web with haptics on', () => {
    mount();
    expect(screen.getByRole('switch').hasAttribute('switch')).toBe(true);
  });

  it('not in the app, where the native tick already fires', () => {
    native = true;
    mount();
    expect(screen.getByRole('switch').hasAttribute('switch')).toBe(false);
  });

  it('not when the person turned haptics off', () => {
    enabled = false;
    mount();
    expect(screen.getByRole('switch').hasAttribute('switch')).toBe(false);
  });

  it('keeps its own drawn track: the switch input has no native appearance', () => {
    const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/controls.css'), 'utf8');
    expect(css).toMatch(/\.ch-switch input\[switch\]\s*\{[^}]*appearance: none;/);
  });
});
