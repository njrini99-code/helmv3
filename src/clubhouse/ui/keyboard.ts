/**
 * Which iPhone keyboard a field opens, and how it behaves (Article VII "Inputs the keyboard understands", WCAG 1.3.5).
 * A field names its kind, and the kind sets everything the keyboard reads: `inputMode`, `type` (and `pattern` for a
 * whole number), `autoComplete`, `autoCapitalize`, `autoCorrect`, `spellCheck`, and the return key's label
 * (`enterKeyHint`). `Input` and `Textarea` (ui/Input.tsx) take the kind as a required prop, so a field that forgets
 * one does not compile; `helm/clubhouse-input-keyboard` holds the few raw fields to the same attributes.
 *
 * Whole numbers are `type="text" inputMode="numeric" pattern="[0-9]*"`, not `type="number"`: the number type takes
 * a scroll-wheel step on a desk, lets an `e` through, and reports an empty value for "1." while it is typed. None of
 * the keypads has a minus key, so a signed value (to par) needs its own sign control (GoalSheet's).
 */

export type ChKeyboardKind =
  | 'numeric'
  | 'decimal'
  | 'text'
  | 'name'
  | 'email'
  | 'tel'
  | 'url'
  | 'search'
  | 'code'
  | 'password'
  | 'new-password'
  | 'one-time-code'
  | 'message'
  | 'notes';

/** The kinds a one-line field can be. A note is many lines, so it is a `Textarea`. */
export type ChInputKind = Exclude<ChKeyboardKind, 'notes'>;
/** The kinds a many-line field can be: prose, a message, notes, or a pasted table (`code`: no capitals, no corrections). */
export type ChTextareaKind = Extract<ChKeyboardKind, 'text' | 'message' | 'notes' | 'code'>;

export type ChEnterKeyHint = 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
type InputMode = 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search';

export interface ChKeyboardAttrs {
  type?: string;
  inputMode?: InputMode;
  pattern?: string;
  autoComplete: string;
  autoCapitalize: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect: 'on' | 'off';
  spellCheck: boolean;
  enterKeyHint: ChEnterKeyHint;
}

/** A field that only takes what the person types for themselves: no capitals, no corrections, no spelling marks. */
const literal = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const;
/** Prose: a sentence's capital, corrections and the spelling underline, as Notes and Messages do. */
const prose = { autoCapitalize: 'sentences', autoCorrect: 'on', spellCheck: true } as const;

export const CH_KEYBOARD: Readonly<Record<ChKeyboardKind, ChKeyboardAttrs>> = {
  // The digit pad: strokes, putts, yards, minutes, a place. iOS opens the pad for inputMode alone; the pattern keeps
  // older WebKit on it and lets a <form> say what it takes.
  numeric: { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', autoComplete: 'off', ...literal, enterKeyHint: 'next' },
  // The digit pad with the decimal point (or comma, by region): hours, a rating, metres.
  decimal: { type: 'text', inputMode: 'decimal', autoComplete: 'off', ...literal, enterKeyHint: 'next' },
  text: { type: 'text', inputMode: 'text', autoComplete: 'off', ...prose, enterKeyHint: 'next' },
  // A person's name: a capital on each word, no corrections (they mangle names), the contact's name offered.
  name: { type: 'text', inputMode: 'text', autoComplete: 'name', autoCapitalize: 'words', autoCorrect: 'off', spellCheck: false, enterKeyHint: 'next' },
  email: { type: 'email', inputMode: 'email', autoComplete: 'email', ...literal, enterKeyHint: 'next' },
  tel: { type: 'tel', inputMode: 'tel', autoComplete: 'tel', ...literal, enterKeyHint: 'next' },
  url: { type: 'url', inputMode: 'url', autoComplete: 'url', ...literal, enterKeyHint: 'next' },
  search: { type: 'search', inputMode: 'search', autoComplete: 'off', ...literal, enterKeyHint: 'search' },
  // A code someone reads off a screen (a team code, a course code): capitals, no corrections.
  code: { type: 'text', inputMode: 'text', autoComplete: 'off', autoCapitalize: 'characters', autoCorrect: 'off', spellCheck: false, enterKeyHint: 'go' },
  password: { type: 'password', autoComplete: 'current-password', ...literal, enterKeyHint: 'go' },
  'new-password': { type: 'password', autoComplete: 'new-password', ...literal, enterKeyHint: 'next' },
  // The code a text message brings: iOS offers it above the keypad.
  'one-time-code': { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', autoComplete: 'one-time-code', ...literal, enterKeyHint: 'go' },
  message: { inputMode: 'text', autoComplete: 'off', ...prose, enterKeyHint: 'send' },
  // Return starts a new line.
  notes: { inputMode: 'text', autoComplete: 'off', ...prose, enterKeyHint: 'enter' },
};

/** The attributes a kind sets. `type` is left off a textarea, which has none. */
export function chKeyboard(kind: ChKeyboardKind, element: 'input' | 'textarea' = 'input'): ChKeyboardAttrs {
  const attrs = CH_KEYBOARD[kind];
  if (element === 'input') return { ...attrs, type: attrs.type ?? 'text' };
  const { type: _type, pattern: _pattern, ...rest } = attrs;
  return rest;
}

/** The fields "Next" may move to, in the order a form reads them. */
const FIELDS = 'input, textarea, select';
const SKIP_TYPES = new Set(['hidden', 'checkbox', 'radio', 'range', 'file', 'color', 'submit', 'button', 'reset', 'image']);

function takesFocus(el: Element): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  const f = el as HTMLInputElement;
  if (f.disabled || f.readOnly) return false;
  if (el.tagName === 'INPUT' && SKIP_TYPES.has(f.type)) return false;
  if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  return f.tabIndex >= 0;
}

/**
 * Where "Next" goes from `from`: the next field in its form, or in the sheet or dialog that holds it, or on the page.
 * Null on the last one.
 */
export function nextField(from: HTMLElement): HTMLElement | null {
  const scope: ParentNode = (from as HTMLInputElement).form ?? from.closest('dialog, [role="dialog"], .ch-fsheet') ?? from.ownerDocument;
  const all = Array.from(scope.querySelectorAll(FIELDS));
  const at = all.indexOf(from);
  for (const el of all.slice(at + 1)) if (takesFocus(el)) return el as HTMLElement;
  return null;
}

/** Whether a keydown is a plain Return: not mid-composition (a Japanese or Chinese keyboard confirming), no modifier. */
export function isPlainEnter(e: { key: string; shiftKey: boolean; altKey: boolean; metaKey: boolean; ctrlKey: boolean; nativeEvent?: { isComposing?: boolean; keyCode?: number } }): boolean {
  if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return false;
  return !(e.nativeEvent?.isComposing || e.nativeEvent?.keyCode === 229);
}

/**
 * The pointer that comes with a keyboard on screen: a touch screen (iPhone Safari, the app's WKWebView, a tablet held
 * by hand). Return's labelled behaviour (Next moves, Done submits) is for that keyboard; with a fine pointer and a
 * hardware keyboard the browser's own Enter does the work, submitting the form as on any desk web page (Article VIII).
 */
export const CH_TOUCH_KEYBOARD_QUERY = '(pointer: coarse)';

/** Whether this device types on an on-screen keyboard (see CH_TOUCH_KEYBOARD_QUERY); false when it can't tell. */
export function touchKeyboard(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(CH_TOUCH_KEYBOARD_QUERY)?.matches;
}
