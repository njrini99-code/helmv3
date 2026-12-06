'use client';

import type { ComponentPropsWithRef, FocusEvent, KeyboardEvent } from 'react';
import { KEYBOARD_DONE_BAR_ATTR } from '@/lib/utils/keyboard-done-bar';
import { chKeyboard, isPlainEnter, nextField, touchKeyboard, type ChEnterKeyHint, type ChInputKind, type ChTextareaKind } from './keyboard';

/**
 * The text field and the many-line field, each opening the keyboard its `kind` names (ui/keyboard.ts). The kind is
 * required: a field cannot ship without choosing its keyboard. Every attribute the kind sets can still be given (a
 * sign-in email's `autoComplete="username"`, the last field's `enterKeyHint="done"`, a shown password's
 * `type="text"`); `inputMode` belongs to the kind alone. The class is the caller's, untouched (`ch-input`,
 * `ch-textarea`, or a page's own field).
 *
 * On a touch keyboard, Return does what its label says (Article VII). "Next" moves to the next field in the form,
 * sheet or dialog. A field left on its kind's "Next" checks as it takes focus whether a field follows, and reads
 * "Done" when none does (the last box of a sheet, a field the form grew past), so its key never promises a field that
 * isn't there. On a one-line field, "Done", "Go", "Send" and "Search" submit the form the field is in, once, through
 * `requestSubmit` and the form's default button (so its validation and `onSubmit` run as that button's would, and a
 * disabled one submits nothing); outside a form "Done", "Go" and "Search" put the keyboard away. A caller's own
 * `onKeyDown` runs first and wins: one that calls `preventDefault`, or moves focus itself, is left alone. A note's
 * Return starts a new line, and a message composer owns its own Return. With a fine pointer (a desk and its hardware
 * keyboard) Return is left to the browser, which submits the form as any desk page does (Article VIII): the labels
 * are a touch keyboard's.
 */

export type InputProps = Omit<ComponentPropsWithRef<'input'>, 'inputMode'> & { kind: ChInputKind };
export type TextareaProps = Omit<ComponentPropsWithRef<'textarea'>, 'inputMode'> & { kind: ChTextareaKind };

/** The given props over the kind's, where a given one is set (`enterKeyHint={last ? 'done' : undefined}` keeps the kind's). */
function over<A extends object, P extends object>(attrs: A, props: P): A & P {
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(attrs));
  for (const [k, v] of Object.entries(props)) if (v !== undefined || !(k in attrs)) out[k] = v;
  return out as A & P;
}

/** The form's default button: its first submit button, in the form or tied to it by `form=`. */
function defaultButton(form: HTMLFormElement): HTMLButtonElement | HTMLInputElement | null {
  for (const el of Array.from(form.elements)) {
    if ((el instanceof HTMLButtonElement || el instanceof HTMLInputElement) && el.type === 'submit') return el;
  }
  return null;
}

/** A field on its kind's "next" reads "done" when nothing follows it, decided as it takes focus. */
function settleHint(e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) {
  e.currentTarget.setAttribute('enterkeyhint', nextField(e.currentTarget) ? 'next' : 'done');
}

/** What a plain Return does on a field whose caller left it alone, by the return key the field shows now. */
function onReturn(e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, oneLine: boolean) {
  const el = e.currentTarget;
  const hint = (el.getAttribute('enterkeyhint') ?? undefined) as ChEnterKeyHint | undefined;
  if (e.defaultPrevented || !isPlainEnter(e) || el.ownerDocument.activeElement !== el) return;
  // A desk's Enter is the browser's: implicit submission through the form's default button.
  if (!touchKeyboard()) return;
  if (hint === 'next') {
    e.preventDefault();
    const to = nextField(el);
    if (to) to.focus();
    else el.blur();
    return;
  }
  if (!oneLine) return;
  const form = (el as HTMLInputElement).form;
  if (form && (hint === 'done' || hint === 'go' || hint === 'send' || hint === 'search')) {
    // One submission, by one path: the browser's own implicit submit is stopped, so a form with a submit button and a
    // form without one behave the same. As the browser's would, it goes through the form's default button, and a
    // disabled one (Create, before there is a name) submits nothing.
    e.preventDefault();
    const button = defaultButton(form);
    if (button?.disabled) return;
    if (button) form.requestSubmit(button);
    else form.requestSubmit();
    return;
  }
  if (!form && (hint === 'done' || hint === 'go' || hint === 'search')) el.blur();
}

export function Input({ kind, onKeyDown, onFocus, ...props }: InputProps) {
  const p = over(chKeyboard(kind, 'input'), props);
  const settles = props.enterKeyHint === undefined && p.enterKeyHint === 'next';
  return (
    <input
      {...p}
      onFocus={(e) => {
        if (settles) settleHint(e);
        onFocus?.(e);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        onReturn(e, true);
      }}
    />
  );
}

export function Textarea({ kind, onKeyDown, onFocus, ...props }: TextareaProps) {
  const p = over(chKeyboard(kind, 'textarea'), props);
  const settles = props.enterKeyHint === undefined && p.enterKeyHint === 'next';
  // KB-5: a box whose Return adds a line has no key that puts the keyboard away, so in the app it asks for the system
  // accessory bar's Done (src/lib/utils/capacitor.ts). Mobile Safari draws its own bar; elsewhere the attribute is inert.
  const doneBar = p.enterKeyHint === 'enter' ? { [KEYBOARD_DONE_BAR_ATTR]: '' } : null;
  return (
    <textarea
      {...doneBar}
      {...p}
      onFocus={(e) => {
        if (settles) settleHint(e);
        onFocus?.(e);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        onReturn(e, false);
      }}
    />
  );
}
