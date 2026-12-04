'use client';

import { useEffect, useRef } from 'react';
import type { ChMessagesApi } from '../api/types';
import { nextUnreadId } from './model';

/**
 * Whether Option-Down / Option-Up may move between conversations while focus is in `target`. In a text field the keys
 * belong to the field (Option-Down moves the caret to the paragraph's end on a Mac), so they are taken only when the field
 * is empty or the caret already sits at its very end with nothing selected, where the field has nowhere left to go.
 */
export function mayTakeOptionArrow(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return true;
  if (target.isContentEditable) return false;
  if (target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && /^(text|search|email|url|tel|)$/.test(target.type))) {
    const { value, selectionStart, selectionEnd } = target;
    if (!value) return true;
    return selectionStart === value.length && selectionEnd === value.length;
  }
  return true;
}

/**
 * MSG-8 (owner pick, 3 Dec 2026): on the desk, Option-Down opens the next unread conversation (the rail's order, muted
 * ones skipped) and Option-Up goes back to the one it left. The rail's own Up and Down (useRovingRows) ignore Option, so
 * the two never both move.
 */
export function useNextUnreadKey(api: Pick<ChMessagesApi, 'convs' | 'pins' | 'selectedId' | 'select'>) {
  const live = useRef(api);
  live.current = api;
  const back = useRef<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.defaultPrevented) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (!mayTakeOptionArrow(e.target)) return;
      // A menu, sheet or dialog open over the page keeps its keys.
      if (e.target instanceof Element && e.target.closest('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      const a = live.current;
      if (e.key === 'ArrowDown') {
        const id = nextUnreadId(a.convs, a.pins?.ids, a.selectedId);
        if (!id) return;
        e.preventDefault();
        back.current = a.selectedId;
        a.select(id);
        return;
      }
      const prev = back.current;
      if (!prev || prev === a.selectedId || !a.convs.some((c) => c.id === prev)) return;
      e.preventDefault();
      back.current = null;
      a.select(prev);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
