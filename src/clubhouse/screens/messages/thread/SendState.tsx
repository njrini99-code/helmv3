'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { m as M } from 'motion/react';
import { useChReducedMotion } from '@/clubhouse/lib/reduced-motion';
import { AlertCircle, ArrowUp, Eye, RotateCw, Trash2 } from 'lucide-react';
import type { ChMessagesApi } from '../api/types';
import type { ChMsg } from '../model';
import type { MenuItem } from '../../../ui/Menu';
import { Icon } from '../../../ui/Icon';
import { chTween } from '../../../lib/motion';
import { GlassMenu, type GlassAnchor } from '../overlays/GlassMenu';

/** MSG-3: a message still unconfirmed after this long says "Sending…" under it, so a quick send never flickers it. */
export const SENDING_AFTER_MS = 1000;

/** What the state's menu is called, for VoiceOver and the red mark's own name. */
export function sendStateLabel(m: Pick<ChMsg, 'failed' | 'waiting'>): string {
  if (m.failed === 'unknown') return 'Couldn’t confirm this message sent';
  if (m.failed) return 'This message wasn’t delivered';
  return 'This message is waiting for signal';
}

/**
 * The menu a failed or waiting message opens (MSG-3, MSG-1; iPhone Messages' pattern). Not delivered: Try again (same
 * id, 71401) and Delete message (this device's copy only, as Discard was). Couldn't confirm (CH-7017): Check the thread
 * leads, since the message may have arrived (71501), then the same two. Waiting for signal: Send now and Delete message.
 */
export function sendStateItems(api: Pick<ChMessagesApi, 'retry' | 'discard' | 'refetchMsgs' | 'sendWaiting'>, m: Pick<ChMsg, 'id' | 'failed' | 'waiting'>): MenuItem[] {
  const del: MenuItem = { label: 'Delete message', icon: Trash2, danger: true, onSelect: () => api.discard(m.id) };
  if (m.failed) {
    const again: MenuItem = { label: 'Try again', icon: RotateCw, onSelect: () => api.retry(m.id) };
    return m.failed === 'unknown'
      ? [{ label: 'Check the thread', icon: Eye, onSelect: () => api.refetchMsgs() }, again, del]
      : [again, del];
  }
  return [{ label: 'Send now', icon: ArrowUp, onSelect: () => api.sendWaiting?.() }, del];
}

/**
 * The menu's state for one bubble: `open` from the red mark, the bubble itself or the VoiceOver key, and the menu to
 * mount (kept through its fade out, as the row menus are).
 */
export function useSendStateMenu(api: ChMessagesApi, m: ChMsg): { open: (anchor: GlassAnchor) => void; menu: ReactNode } {
  const [state, setState] = useState<{ anchor: GlassAnchor; open: boolean } | null>(null);
  const open = useCallback((anchor: GlassAnchor) => setState({ anchor, open: true }), []);
  const close = useCallback(() => setState((s) => (s ? { ...s, open: false } : s)), []);
  const menu = state && (m.failed || m.waiting) ? <GlassMenu open={state.open} anchor={state.anchor} items={sendStateItems(api, m)} label={sendStateLabel(m)} onClose={close} /> : null;
  return { open, menu };
}

/**
 * MSG-3: the red mark beside a message that wasn't delivered, a 44 px key (iPhone Messages' "!"). It opens the menu
 * above; the line under the bubble still says what happened, as an alert (CH-7016 / CH-7017).
 */
export function FailedMark({ m, onOpen }: { m: ChMsg; onOpen: (anchor: HTMLElement) => void }) {
  return (
    <button data-ctl="CTL-P007-157"
      type="button"
      className="ch-ms-msg__fail-mark"
      aria-haspopup="menu"
      aria-label={`${sendStateLabel(m)}. Options`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(e.currentTarget);
      }}
    >
      <Icon icon={AlertCircle} size={22} />
    </button>
  );
}

/**
 * MSG-3: "Sending…" under a message the server hasn't confirmed after a second; then the receipt takes its place. It fades
 * in over the quick beat; under Reduce Motion or Animations off it is simply there. Not announced: your own send is not
 * news (CH-7601), and the composer clearing says enough.
 */
export function SendingLine({ reduced: forced }: { reduced?: boolean }) {
  // Reduce Motion or Animations off (either one), or the thread's own say: the line appears without a fade.
  const reduced = useChReducedMotion() || !!forced;
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setLate(true), SENDING_AFTER_MS);
    return () => window.clearTimeout(t);
  }, []);
  if (!late) return null;
  return (
    <M.span className="ch-ms-msg__state" data-ch-send-state="sending" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={chTween('quick', reduced)}>
      Sending…
    </M.span>
  );
}
