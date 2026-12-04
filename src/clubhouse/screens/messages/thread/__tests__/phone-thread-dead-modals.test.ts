import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Bug (Messages tab scout, 2026-12-03): PhoneThread carried a message-actions `Modal` hard-wired `open={false}` and an
 * `EditMessageModal` hard-wired `message={null}`, neither of which could ever show. The hold menu (HoldLift) carries the
 * actions and the composer edits in place, so both are gone; Delete's dialog stays.
 */
const src = readFileSync(resolve(__dirname, '../PhoneThread.tsx'), 'utf8');

describe('PhoneThread has no unreachable dialogs', () => {
  it('no dialog is mounted shut for good', () => {
    expect(src).not.toMatch(/open=\{false\}/);
    expect(src).not.toMatch(/message=\{null\}/);
    expect(src).not.toMatch(/\bEditMessageModal\b/);
    expect(src).not.toMatch(/from '\.\.\/\.\.\/\.\.\/ui\/Modal'/);
  });

  it('the live paths are still wired: the hold menu, edit in the composer, and Delete’s dialog', () => {
    expect(src).toMatch(/<HoldLift\b/);
    expect(src).toMatch(/editing=\{editing\}/);
    expect(src).toMatch(/<DeleteMessageModal api=\{api\} message=\{deleting\}/);
  });
});
