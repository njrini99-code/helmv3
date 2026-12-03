import { afterEach, beforeEach, expect } from 'vitest';
import { CH_TOUCH_KEYBOARD_QUERY } from '../keyboard';

/**
 * Layer 3 of the input-keyboards test method (2026-12-03): what a rendered form's fields tell the iPhone keyboard.
 * Reads the DOM a form renders, so a spread prop or a wrapper component is seen as the browser sees it.
 */

/** Every field a person types into: text boxes, search boxes, spin buttons, comboboxes and password boxes (no role). */
export function typedFields(root: ParentNode = document): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('input, textarea')).filter((el) => {
    if (el.tagName === 'TEXTAREA') return true;
    const type = (el as HTMLInputElement).type;
    return !['checkbox', 'radio', 'range', 'file', 'color', 'hidden', 'submit', 'button', 'reset', 'image', 'date', 'time', 'datetime-local', 'month', 'week'].includes(type);
  });
}

const SEMANTIC = new Set(['email', 'tel', 'url', 'search', 'password', 'number']);
const HINTS = new Set(['enter', 'done', 'go', 'next', 'previous', 'search', 'send']);

/** A field's name for a failure message. */
export const fieldName = (el: Element) => el.getAttribute('aria-label') || el.id || el.getAttribute('name') || el.getAttribute('placeholder') || el.outerHTML.slice(0, 80);

/**
 * Every typed field names its keyboard (an inputmode or a semantic type), its return key (enterkeyhint) and its
 * autocomplete. Returns the fields, for the form's own assertions.
 */
export function expectDeclaredKeyboards(root: ParentNode = document): HTMLElement[] {
  const fields = typedFields(root);
  expect(fields.length, 'the form renders typed fields').toBeGreaterThan(0);
  for (const el of fields) {
    const type = (el as HTMLInputElement).type;
    const mode = el.getAttribute('inputmode');
    expect(!!mode || (el.tagName === 'INPUT' && SEMANTIC.has(type)), `${fieldName(el)} names its keyboard`).toBe(true);
    expect(HINTS.has(el.getAttribute('enterkeyhint') ?? ''), `${fieldName(el)} names its return key`).toBe(true);
    expect(el.getAttribute('autocomplete'), `${fieldName(el)} says what to autofill`).toBeTruthy();
  }
  return fields;
}

export interface KeyboardShape {
  inputMode?: string | null;
  type?: string;
  enterKeyHint?: string;
  autoComplete?: string;
  autoCapitalize?: string;
  pattern?: string | null;
}

/** One field's keyboard attributes, as the DOM carries them. */
export function expectKeyboard(el: HTMLElement, want: KeyboardShape) {
  const name = fieldName(el);
  if (want.inputMode !== undefined) expect(el.getAttribute('inputmode'), `${name} inputmode`).toBe(want.inputMode);
  if (want.type !== undefined) expect((el as HTMLInputElement).type, `${name} type`).toBe(want.type);
  if (want.enterKeyHint !== undefined) expect(el.getAttribute('enterkeyhint'), `${name} enterkeyhint`).toBe(want.enterKeyHint);
  if (want.autoComplete !== undefined) expect(el.getAttribute('autocomplete'), `${name} autocomplete`).toBe(want.autoComplete);
  if (want.autoCapitalize !== undefined) expect(el.getAttribute('autocapitalize'), `${name} autocapitalize`).toBe(want.autoCapitalize);
  if (want.pattern !== undefined) expect(el.getAttribute('pattern'), `${name} pattern`).toBe(want.pattern);
}

/** The digit pad: a whole number's (`[0-9]*`) or a decimal's. */
export function expectDigitPad(el: HTMLElement, decimal = false) {
  expectKeyboard(el, decimal ? { inputMode: 'decimal' } : { inputMode: 'numeric', pattern: '[0-9]*' });
}

/**
 * Type on a touch keyboard (`(pointer: coarse)`) for every test in the calling file: Return's labelled behaviour is a
 * touch keyboard's, and jsdom's matchMedia answers no to everything. Wraps whatever matchMedia the file set up, so a
 * file's own phone or desk layout answers still stand. Call at the top level, after the file's own beforeEach.
 */
export function onTouchKeyboard() {
  let prev: typeof window.matchMedia;
  beforeEach(() => {
    prev = window.matchMedia;
    window.matchMedia = ((query: string) => {
      if (query !== CH_TOUCH_KEYBOARD_QUERY) return prev.call(window, query);
      const noop = () => undefined;
      return { matches: true, media: query, onchange: null, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop, dispatchEvent: () => false };
    }) as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = prev;
  });
}
