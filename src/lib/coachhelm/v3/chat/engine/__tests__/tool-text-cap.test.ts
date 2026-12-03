import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { capToolText, TOOL_TEXT_MAX_CHARS } from '../loop';

describe('capToolText (audit 2026-12-02, finding 14)', () => {
  it('leaves an ordinary read alone', () => {
    const text = 'Avery: 0.4 strokes gained putting.\nBlake: -0.2.';
    expect(capToolText(text)).toBe(text);
    expect(capToolText('x'.repeat(TOOL_TEXT_MAX_CHARS))).toHaveLength(TOOL_TEXT_MAX_CHARS);
  });

  it('cuts an oversized read at a line, says so, and stays inside the bound', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `Player ${i}: ${(i / 7).toFixed(3)} strokes gained putting over 20 rounds.`).join('\n');
    const capped = capToolText(text);
    expect(capped.length).toBeLessThanOrEqual(TOOL_TEXT_MAX_CHARS);
    expect(capped).toContain('This read was cut here because it was too long');
    // No half line is left before the note.
    const body = capped.split('\n').slice(0, -1);
    expect(body.every((line) => /^Player \d+: -?\d+\.\d{3} strokes gained putting over 20 rounds\.$/.test(line))).toBe(true);
  });

  it('bounds a single enormous line too', () => {
    const capped = capToolText(JSON.stringify({ rows: 'y'.repeat(200_000) }));
    expect(capped.length).toBeLessThanOrEqual(TOOL_TEXT_MAX_CHARS);
    expect(capped).toContain('cut here');
  });
});
