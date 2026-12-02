'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Field } from '../ui/Field';
import { FormSheet } from '../ui/FormSheet';
import { useToast } from '../ui/Toast';
import { haptic } from '../lib/haptics';
import { REPORT_MAX, sendProblemReport } from '../lib/report-problem';
import type { ChRole } from './nav';
import { CH_REPORT_EVENT } from './report-open';
import { sectionTitle } from './section-switch';

type Phase = 'idle' | 'sending' | 'failed' | 'offline';

/**
 * Where focus goes when the menu or sheet that opened this one has shut: the desk's account key, else the phone's section
 * title. Send a suggestion (SendSuggestion.tsx) opens from the same places and shares it.
 */
export function backToAccount(): HTMLElement | null {
  const key = Array.from(document.querySelectorAll<HTMLElement>('.ch-root .ch-identity')).find((el) => el.offsetParent !== null);
  return key ?? sectionTitle();
}

function offline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

const FAILED = {
  failed: 'Your report didn’t send. Your words are kept here, so you can try again.',
  offline: 'You’re offline. Reconnect, then try again. Your words are kept here.',
} as const;

/**
 * Report a problem (CH-1912, CH-1005): one sheet for the whole shell, mounted once by ClubhouseFrame and opened by
 * `openReportProblem()` from the desk's account menu, the phone's account sheet and the command palette. One field, What
 * went wrong?, and a line saying what goes with it (the screen and the last few steps, never a name or an email).
 *
 * Send stays off while the field is empty. Sending holds the sheet (it can't be closed mid-send); sent, it closes with a
 * success tick and a toast; refused or unanswered (lib/report-problem.ts, 12 s at most), it stays open with the words kept,
 * says why, and Send becomes Try again. Cancel with words in the field asks first (FormSheet's discard question).
 */
export function ReportProblemHost({ role, pathname, search }: { role: ChRole; pathname: string; search: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  // Where the person was when they opened it: a send reports that screen, even if a late navigation moves the shell.
  const place = useRef({ role, pathname, search });
  const live = useRef({ role, pathname, search });
  live.current = { role, pathname, search };

  useEffect(() => {
    const onOpen = () => {
      place.current = live.current;
      setPhase((p) => (p === 'sending' ? p : 'idle'));
      // No trail step of its own: the steps a report carries are the ones that led to it, not the sheet's.
      setOpen(true);
    };
    window.addEventListener(CH_REPORT_EVENT, onOpen);
    return () => window.removeEventListener(CH_REPORT_EVENT, onOpen);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setText('');
    setPhase('idle');
  }, []);

  const send = async () => {
    if (phase === 'sending' || !text.trim()) return;
    haptic('press');
    if (offline()) {
      haptic('error');
      setPhase('offline');
      return;
    }
    setPhase('sending');
    const ok = await sendProblemReport(text, place.current);
    if (ok) {
      haptic('success');
      close();
      toast({ title: 'Report sent', body: 'Thank you. It helps us fix what went wrong.', code: 'CH-1912' });
      return;
    }
    haptic('error');
    setPhase(offline() ? 'offline' : 'failed');
  };

  const sending = phase === 'sending';
  const failed = phase === 'failed' || phase === 'offline';
  const empty = !text.trim();
  return (
    <FormSheet
      open={open}
      onClose={close}
      code={failed ? 'CH-1005' : 'CH-1912'}
      title="Report a problem"
      actionLabel={sending ? 'Sending…' : failed ? 'Try again' : 'Send'}
      actionDisabled={empty}
      busy={sending}
      dirty={!empty}
      onAction={() => void send()}
      fallbackFocus={backToAccount}
    >
      <div className="ch-report">
        <Field label="What went wrong?" help="Sent with the screen you’re on and your last few steps. Never your name or email." error={failed ? FAILED[phase] : null}>
          {(control) => (
            <textarea
              {...control}
              className="ch-textarea ch-report__text"
              rows={5}
              maxLength={REPORT_MAX}
              placeholder="A number that looks wrong, a button that did nothing, a screen that was confusing"
              value={text}
              readOnly={sending}
              autoComplete="off"
              onChange={(e) => {
                setText(e.target.value);
                if (failed) setPhase('idle');
              }}
            />
          )}
        </Field>
      </div>
    </FormSheet>
  );
}
