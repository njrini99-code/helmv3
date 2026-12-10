import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { COMPARISON_SOURCES } from '@/lib/coachhelm/core/insights/types';

/**
 * Static guard: no hard-coded `comparison_source` string in a generator may fall outside the canonical enum.
 *
 * Kept from the retired baseline-registry test (2026-12-10): the registry had no caller and went with the v2 → core
 * move, but this scan guards live generators. It compares the SOURCE STRING to a tuple only; it never checks that the
 * accompanying label and value match what was measured (`long-approach-3putt-cascade.ts` once shipped a canonical
 * 'pga_baseline' against a conditional measure). A green run means "no typo'd enum value", nothing more.
 */
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts')) out.push(p);
  }
  return out;
}

describe('generator files use only canonical comparison_source values', () => {
  it('no hard-coded comparison_source string is outside the canonical set', () => {
    const minerFiles = [
      'src/lib/coachhelm/core/mining',
      // v3 was unscanned until 2026-08-17. 22 hard-coded sites live under these
      // two trees, every one of them emitting a card a coach reads.
      'src/lib/coachhelm/v3/generators',
      'src/lib/coachhelm/v3/composite/rules',
    ].flatMap(walk);
    const canonical = new Set<string>(COMPARISON_SOURCES);
    const offenders: Array<{ file: string; line: number; value: string }> = [];

    for (const file of minerFiles) {
      const text = readFileSync(file, 'utf-8');
      text.split('\n').forEach((line, i) => {
        const m = line.match(/comparison_source:\s*['"]([^'"]+)['"]/);
        const captured = m?.[1];
        if (captured && !canonical.has(captured)) {
          offenders.push({ file, line: i + 1, value: captured });
        }
      });
    }

    expect(
      offenders,
      `Found comparison_source strings not in canonical set:\n${JSON.stringify(offenders, null, 2)}`,
    ).toEqual([]);
  });
});
