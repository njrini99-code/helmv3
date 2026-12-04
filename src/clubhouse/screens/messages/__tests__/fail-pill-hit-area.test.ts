import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Bug (Messages tab scout, 2026-12-03): Try again and Discard under a failed bubble were about 18 px tall. MSG-3 (owner
 * pick, 3 Dec 2026) replaced the two small buttons with one red mark beside the bubble, iPhone Messages' pattern: a full
 * 44 px key that opens Try again and Delete message (jsdom draws no layout, so the rule is read as text).
 */
const css = readFileSync(resolve(__dirname, '../../../styles/messages-thread.css'), 'utf8');
const rule = (selector: string) => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('the failed-send mark (MSG-3)', () => {
  it('is a 44 px square key in the error red', () => {
    const mark = rule('[data-ch-ms-v2] .ch-ms-msg__fail-mark');
    expect(mark).toMatch(/width: 44px;/);
    expect(mark).toMatch(/height: 44px;/);
    expect(mark).toMatch(/color: var\(--ch-flag\);/);
    expect(mark).toMatch(/flex: none;/);
  });

  it('the line under the bubble holds no buttons any more: it only says what happened', () => {
    expect(css).not.toMatch(/\.ch-ms-msg__fail button/);
    const receipt = readFileSync(resolve(__dirname, '../thread/BubbleReceipt.tsx'), 'utf8');
    expect(receipt).not.toMatch(/<button/);
  });

  it('the bubble gives way to the key instead of wrapping it under', () => {
    expect(rule('[data-ch-ms-v2] .ch-ms-msg.is-failed .ch-ms-msg__stack,\n[data-ch-ms-v2] .ch-ms-msg.is-waiting .ch-ms-msg__stack')).toMatch(/max-width: calc\(100% - 36px\);/);
  });
});
