// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClubhouseMarker } from '../../shell/context';
import { CH_DRAFT_MAX_AGE_MS, CH_DRAFT_PREFIX, clearAllLocalDrafts, draftKey, readDraft, useLocalDraft, writeDraft } from '../use-local-draft';

/** KB-3 and KB-4 (owner picks, 3 Dec 2026): a typed draft kept on this device, per person and record, never shared. */
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

const as = (userId: string | null) =>
  function Wrap({ children }: { children: ReactNode }) {
    return (
      <ClubhouseMarker {...{ role: "coach" as const }} userId={userId}>
        {children}
      </ClubhouseMarker>
    );
  };

describe('draft keys', () => {
  it('are per person, scope and record', () => {
    expect(draftKey('u1', 'tournaments.holes', 'e1')).toBe(`${CH_DRAFT_PREFIX}u1:tournaments.holes:e1`);
    expect(draftKey('u1', 'tournaments.holes', 'e1')).not.toBe(draftKey('u2', 'tournaments.holes', 'e1'));
    expect(draftKey('u1', 'tournaments.holes', 'e1')).not.toBe(draftKey('u1', 'tournaments.holes', 'e2'));
  });

  it('do not exist with no one signed in, so nothing is kept', () => {
    expect(draftKey(null, 's', 'r')).toBeNull();
    expect(writeDraft(null, { a: 1 })).toBeNull();
    expect(localStorage.length).toBe(0);
  });
});

describe('reading and writing', () => {
  it('round-trips a value with the time it was kept', () => {
    const key = draftKey('u1', 's', 'r');
    expect(writeDraft(key, { title: 'Short game' }, 1000)).toBe(1000);
    expect(readDraft(key, 2000)).toEqual({ value: { title: 'Short game' }, savedAt: 1000 });
  });

  it('drops a draft older than a week, and a malformed one', () => {
    const key = draftKey('u1', 's', 'r')!;
    writeDraft(key, { a: 1 }, 0);
    expect(readDraft(key, CH_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
    localStorage.setItem(key, '{not json');
    expect(readDraft(key)).toBeNull();
    localStorage.setItem(key, JSON.stringify({ value: 1 }));
    expect(readDraft(key)).toBeNull();
  });

  it('a refused write (full quota, private mode) keeps nothing and does not throw', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    expect(writeDraft(draftKey('u1', 's', 'r'), { a: 1 })).toBeNull();
  });

  it('sign-out sweeps every draft on the device, whoever kept it, and nothing else', () => {
    writeDraft(draftKey('u1', 's', 'a'), 1);
    writeDraft(draftKey('u2', 's', 'b'), 2);
    localStorage.setItem('ch-other', 'kept');
    clearAllLocalDrafts();
    expect(Object.keys(localStorage)).toEqual(['ch-other']);
  });
});

describe('useLocalDraft', () => {
  it('finds the signed-in person’s draft after mount, and never another person’s', () => {
    const at = Date.now();
    writeDraft(draftKey('u1', 'calendar.new-event', 't1'), { title: 'Short game' }, at);
    const mine = renderHook(() => useLocalDraft<{ title: string }>('calendar.new-event', 't1'), { wrapper: as('u1') });
    expect(mine.result.current.found).toEqual({ value: { title: 'Short game' }, savedAt: at });
    const theirs = renderHook(() => useLocalDraft<{ title: string }>('calendar.new-event', 't1'), { wrapper: as('u2') });
    expect(theirs.result.current.found).toBeNull();
  });

  it('keeps nothing outside the shell (no user id)', () => {
    const { result } = renderHook(() => useLocalDraft<number>('s', 'r'), { wrapper: as(null) });
    act(() => result.current.keep(1));
    expect(result.current.keptAt).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('keeps, says when, and clears', () => {
    vi.spyOn(Date, 'now').mockReturnValue(42);
    const { result } = renderHook(() => useLocalDraft<number>('s', 'r'), { wrapper: as('u1') });
    act(() => result.current.keep(7));
    expect(result.current.keptAt).toBe(42);
    expect(readDraft(draftKey('u1', 's', 'r'))).toEqual({ value: 7, savedAt: 42 });
    act(() => result.current.clear());
    expect(result.current.keptAt).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('reads nothing and keeps nothing while disabled (a closed form, an edit)', () => {
    writeDraft(draftKey('u1', 's', 'r'), 1);
    const { result } = renderHook(() => useLocalDraft<number>('s', 'r', false), { wrapper: as('u1') });
    expect(result.current.found).toBeNull();
    act(() => result.current.keep(2));
    expect(readDraft<number>(draftKey('u1', 's', 'r'))?.value).toBe(1);
  });

  it('dismiss answers the offer and leaves the stored draft alone', () => {
    writeDraft(draftKey('u1', 's', 'r'), 1);
    const { result } = renderHook(() => useLocalDraft<number>('s', 'r'), { wrapper: as('u1') });
    act(() => result.current.dismiss());
    expect(result.current.found).toBeNull();
    expect(readDraft<number>(draftKey('u1', 's', 'r'))?.value).toBe(1);
  });
});
