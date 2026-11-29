import { describe, expect, it, vi } from 'vitest';

/**
 * A sign in reached without the landing (the app, a bookmark, a sign out) loads the course through next/dynamic. Once
 * it has, the welcome's course must draw on its first frame as it does after the landing's preload: through the lazy
 * chunk again, the daytime still showed for a beat under the greeting and the course then cut in over it.
 */
const loaders = vi.hoisted(() => [] as Array<() => Promise<unknown>>);
vi.mock('next/dynamic', () => ({
  default: (loader: () => Promise<unknown>) => {
    loaders.push(loader);
    return () => null;
  },
}));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('../GolfScene', () => ({ GolfScene: () => null }));

import '../SceneMount';
import { preloadedScene } from '../scene-preload';

describe('the course loaded on one screen is there for the next', () => {
  it('marks the course as loaded when the lazy chunk resolves', async () => {
    expect(preloadedScene()).toBeNull();
    expect(loaders).toHaveLength(1);
    await loaders[0]!();
    expect(preloadedScene()).not.toBeNull();
  });
});
