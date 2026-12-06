import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const bridge = vi.hoisted(() => ({
  isNativeApp: vi.fn(() => true),
  triggerHaptic: vi.fn(async () => {}),
  triggerSelectionHaptic: vi.fn(async () => {}),
  selectionStart: vi.fn(async () => {}),
  selectionChanged: vi.fn(async () => {}),
  selectionEnd: vi.fn(async () => {}),
}));
vi.mock('@/lib/utils/capacitor', () => bridge);
vi.mock('@/lib/utils/haptics-pref', () => ({ areHapticsEnabled: () => true }));

import { CH_HAPTICS, haptic } from '../lib/haptics';

/**
 * The haptic map (motion audit 2026-12-03, doctrine edit 5; `.claude/rules/clubhouse.md`): selection for a picker,
 * segment or scrub; light (`press`) for a threshold crossing or a drag pick-up; medium (`commit`) for a drag-drop
 * commit; success, warning and error for a write that landed, a confirmed destructive action and a rejected one. A bare
 * impact is banned: only lib/haptics.ts reaches the native bridge.
 */
const ROOT = process.cwd();
const HAPTICS = 'src/clubhouse/lib/haptics.ts';

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === '__tests__' ? [] : files(join(dir, e.name))) : /\.(?:ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

beforeEach(() => {
  for (const fn of Object.values(bridge)) fn.mockClear();
});

describe('the haptic map', () => {
  it('six kinds, each on one native feedback', () => {
    expect(Object.fromEntries(Object.entries(CH_HAPTICS).map(([k, v]) => [k, v.native]))).toEqual({
      select: 'selection',
      press: 'light',
      commit: 'medium',
      success: 'success',
      warning: 'warning',
      error: 'error',
    });
  });

  it('haptic() plays the mapped feedback and nothing else', async () => {
    for (const kind of ['press', 'commit', 'success', 'warning', 'error'] as const) {
      haptic(kind);
      await Promise.resolve();
      expect(bridge.triggerHaptic).toHaveBeenLastCalledWith(CH_HAPTICS[kind].native);
    }
    haptic('select');
    await Promise.resolve();
    expect(bridge.triggerSelectionHaptic).toHaveBeenCalledTimes(1);
    expect(bridge.triggerHaptic).toHaveBeenCalledTimes(5);
    expect(bridge.triggerHaptic).not.toHaveBeenCalledWith('heavy');
  });

  it('a kind outside the map plays nothing (a bare impact cannot slip through at runtime either)', async () => {
    haptic('impact' as never);
    haptic('heavy' as never);
    await Promise.resolve();
    expect(bridge.triggerHaptic).not.toHaveBeenCalled();
  });

  it('nothing in Clubhouse but lib/haptics.ts reaches the native haptics bridge', () => {
    const offenders = files(join(ROOT, 'src/clubhouse'))
      .map((path) => ({ file: relative(ROOT, path), src: readFileSync(path, 'utf8') }))
      .filter(({ file }) => file !== HAPTICS)
      .filter(({ src }) => /@capacitor\/haptics|\b(?:triggerHaptic|triggerSelectionHaptic|selectionStart|selectionChanged|selectionEnd|impactAsync|Haptics\.impact)\b/.test(src))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });
});
