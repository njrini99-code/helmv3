import { describe, expect, it } from 'vitest';

import { revisionKeyFor } from '../revision-key';
import { resolveLifecycleOnWrite } from '../lifecycle-policy';

const base = { sample_n: 30, window_start: '2026-08-01', window_end: '2026-10-01', newest_round_id: 'r7' };

describe('revisionKeyFor', () => {
  it('keys a stamped read on the newest round and the window start, never on sample_n|window_end', () => {
    expect(revisionKeyFor(base)).toBe('r:r7|2026-08-01');
    expect(revisionKeyFor(base)).not.toBe('30|2026-10-01');
  });

  it('a sample count that moves without a new round is NOT a new revision', () => {
    expect(revisionKeyFor({ ...base, sample_n: 31 })).toBe(revisionKeyFor(base));
  });

  it('a new newest round, or a moved window, is a new revision', () => {
    expect(revisionKeyFor({ ...base, newest_round_id: 'r8' })).not.toBe(revisionKeyFor(base));
    expect(revisionKeyFor({ ...base, window_start: '2026-08-05' })).not.toBe(revisionKeyFor(base));
  });

  it('falls back to the legacy key for an unstamped row', () => {
    expect(revisionKeyFor({ sample_n: 12, window_start: '', window_end: '' })).toBe('12|');
    expect(revisionKeyFor({ sample_n: 30, window_start: '2026-08-01', window_end: '2026-10-01', newest_round_id: '' })).toBe('30|2026-10-01');
  });

  it('three looks at the same rounds can no longer mature a read', () => {
    let keys: readonly string[] = [];
    for (const n of [30, 31, 32]) {
      const d = resolveLifecycleOnWrite({
        existing: 'detected',
        confidence: 0.9,
        movedThisWrite: true,
        evidenceRevisionKey: revisionKeyFor({ ...base, sample_n: n }),
        priorMaturationKeys: keys,
        promotionEnabled: true,
      });
      keys = d.maturationKeys ?? keys;
      expect(d.next).toBe('detected');
    }
    expect(keys).toEqual(['r:r7|2026-08-01']);
  });
});
