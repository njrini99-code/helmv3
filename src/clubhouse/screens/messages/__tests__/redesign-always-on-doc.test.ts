import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Doc drift (Messages tab scout, 2026-12-03): the feature doc said the Messages redesign flag was off, while the screen
 * always sets `data-ch-ms-v2`. The doc follows the code.
 */
const root = resolve(__dirname, '../../../../..');
const screen = readFileSync(resolve(root, 'src/clubhouse/screens/messages/MessagesScreen.tsx'), 'utf8');
const container = readFileSync(resolve(root, 'src/clubhouse/screens/messages/Messages.tsx'), 'utf8');
const doc = readFileSync(resolve(root, 'memory/features/team-communications.md'), 'utf8');

describe('the Messages redesign is always on, and the feature doc says so', () => {
  it('the screen sets the redesign root unconditionally, and the rail hooks run enabled', () => {
    expect(screen).toMatch(/<div data-ch-ms-v2="" style=\{\{ display: "contents" \}\}>/);
    expect(container).toMatch(/useRowMutes\(data\.viewerUserId, true\)/);
    expect(container).toMatch(/useConversationPins\([^)]*, true, /);
  });

  it('the doc no longer describes a flag-off Messages', () => {
    expect(doc).toMatch(/## Messages redesign \(always on\)/);
    expect(doc).not.toMatch(/Messages redesign \(flag off/);
    expect(doc).not.toMatch(/golf_messages_redesign_v1` is the redesigned Clubhouse Messages\. It is off/);
    expect(doc).not.toMatch(/With the flag off, the hook sends no request/);
  });
});
