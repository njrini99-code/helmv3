import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input, Textarea } from '../Input';
import { CH_KEYBOARD, CH_TOUCH_KEYBOARD_QUERY, touchKeyboard, type ChInputKind } from '../keyboard';
import { expectDeclaredKeyboards, expectKeyboard, onTouchKeyboard } from './keyboard-fields';
import { KEYBOARD_DONE_BAR_ATTR } from '@/lib/utils/keyboard-done-bar';

// Layer 3 of the input-keyboards test method (2026-12-03): what each keyboard kind puts on the field, and that Return
// does what its label says. Fake timers with user-event's advanceTimers, flushed after each test.
// shouldAdvanceTime as the repo’s other user-event suites do: user-event awaits its own zero delay between keys.
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
});
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

describe('Input kinds', () => {
  const rows: [ChInputKind, { type: string; inputMode: string | null; pattern: string | null; autoComplete: string; autoCapitalize: string; autoCorrect: string; spellCheck: string; enterKeyHint: string }][] = [
    ['numeric', { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'next' }],
    ['decimal', { type: 'text', inputMode: 'decimal', pattern: null, autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'next' }],
    ['text', { type: 'text', inputMode: 'text', pattern: null, autoComplete: 'off', autoCapitalize: 'sentences', autoCorrect: 'on', spellCheck: 'true', enterKeyHint: 'next' }],
    ['name', { type: 'text', inputMode: 'text', pattern: null, autoComplete: 'name', autoCapitalize: 'words', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'next' }],
    ['email', { type: 'email', inputMode: 'email', pattern: null, autoComplete: 'email', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'next' }],
    ['tel', { type: 'tel', inputMode: 'tel', pattern: null, autoComplete: 'tel', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'next' }],
    ['url', { type: 'url', inputMode: 'url', pattern: null, autoComplete: 'url', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'next' }],
    ['search', { type: 'search', inputMode: 'search', pattern: null, autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'search' }],
    ['code', { type: 'text', inputMode: 'text', pattern: null, autoComplete: 'off', autoCapitalize: 'characters', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'go' }],
    ['password', { type: 'password', inputMode: null, pattern: null, autoComplete: 'current-password', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'go' }],
    ['new-password', { type: 'password', inputMode: null, pattern: null, autoComplete: 'new-password', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'next' }],
    ['one-time-code', { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', autoComplete: 'one-time-code', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: 'false', enterKeyHint: 'go' }],
    ['message', { type: 'text', inputMode: 'text', pattern: null, autoComplete: 'off', autoCapitalize: 'sentences', autoCorrect: 'on', spellCheck: 'true', enterKeyHint: 'send' }],
  ];

  it('covers every one-line kind', () => {
    expect(rows.map(([k]) => k).sort()).toEqual(Object.keys(CH_KEYBOARD).filter((k) => k !== 'notes').sort());
  });

  it.each(rows)('%s', (kind, want) => {
    render(<Input kind={kind} aria-label="Field" />);
    const el = document.querySelector('input')!;
    expect(el.getAttribute('type')).toBe(want.type);
    expectKeyboard(el, { inputMode: want.inputMode, pattern: want.pattern, autoComplete: want.autoComplete, autoCapitalize: want.autoCapitalize, enterKeyHint: want.enterKeyHint });
    expect(el.getAttribute('autocorrect')).toBe(want.autoCorrect);
    expect(el.getAttribute('spellcheck')).toBe(want.spellCheck);
  });

  it('takes the caller’s autocomplete, return key and type, and keeps the kind’s where the caller passes undefined', () => {
    render(
      <>
        <Input kind="email" aria-label="Email" autoComplete="username" enterKeyHint="go" />
        <Input kind="password" aria-label="Password" type="text" />
        <Input kind="text" aria-label="Title" enterKeyHint={undefined} />
      </>,
    );
    expectKeyboard(screen.getByLabelText('Email'), { autoComplete: 'username', enterKeyHint: 'go', type: 'email' });
    expectKeyboard(screen.getByLabelText('Password'), { type: 'text', autoComplete: 'current-password' });
    expectKeyboard(screen.getByLabelText('Title'), { enterKeyHint: 'next' });
  });

  it('leaves the class to the caller', () => {
    render(<Input kind="text" aria-label="Plain" />);
    expect(screen.getByLabelText('Plain').getAttribute('class')).toBeNull();
  });
});

describe('Textarea kinds', () => {
  it.each([
    ['notes', 'enter', 'sentences'],
    ['message', 'send', 'sentences'],
    ['text', 'next', 'sentences'],
    ['code', 'go', 'characters'],
  ] as const)('%s', (kind, hint, caps) => {
    render(<Textarea kind={kind} aria-label="Area" />);
    const el = screen.getByLabelText('Area');
    expect(el.hasAttribute('type')).toBe(false);
    expect(el.hasAttribute('pattern')).toBe(false);
    expectKeyboard(el, { inputMode: 'text', enterKeyHint: hint, autoCapitalize: caps, autoComplete: 'off' });
  });
});

function Form({ onSubmit, submitButton = false }: { onSubmit: () => void; submitButton?: boolean }) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Input kind="name" aria-label="Name" />
      <Input kind="numeric" aria-label="Strokes" />
      <Input kind="text" aria-label="Note" enterKeyHint="done" />
      {submitButton && <button type="submit">Save</button>}
    </form>
  );
}

describe('Return on a touch keyboard', () => {
  onTouchKeyboard();

  it('the touch keyboard is the coarse pointer', () => {
    expect(CH_TOUCH_KEYBOARD_QUERY).toBe('(pointer: coarse)');
    expect(touchKeyboard()).toBe(true);
  });

  it('"next" moves down the form, and "done" on the last field submits it once', async () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} />);
    const u = user();
    await u.click(screen.getByLabelText('Name'));
    await u.keyboard('Theo{Enter}');
    expect(document.activeElement).toBe(screen.getByLabelText('Strokes'));
    await u.keyboard('72{Enter}');
    expect(document.activeElement).toBe(screen.getByLabelText('Note'));
    expect(onSubmit).not.toHaveBeenCalled();
    await u.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('submits once in a form that also has a submit button (no second, implicit submit)', async () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} submitButton />);
    const u = user();
    await u.click(screen.getByLabelText('Note'));
    await u.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    // "next" never submits, though the browser's implicit submit would.
    await u.click(screen.getByLabelText('Name'));
    await u.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it.each(['go', 'send', 'search'] as const)('"%s" submits the form once', async (hint) => {
    const onSubmit = vi.fn();
    render(
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Input kind="text" aria-label="Ask" enterKeyHint={hint} />
        <Input kind="text" aria-label="Other" />
      </form>,
    );
    const u = user();
    await u.click(screen.getByLabelText('Ask'));
    await u.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('skips a disabled or read-only field, and puts the keyboard away from the last "next"', async () => {
    render(
      <div role="dialog">
        <Input kind="text" aria-label="First" />
        <Input kind="text" aria-label="Off" disabled />
        <Input kind="text" aria-label="Fixed" readOnly />
        <input type="checkbox" aria-label="Tick" />
        <Input kind="text" aria-label="Last" />
      </div>,
    );
    const u = user();
    await u.click(screen.getByLabelText('First'));
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByLabelText('Last'));
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(document.body);
  });

  it('a last field left on "next" reads "done" once it has focus, and submits the form', async () => {
    const onSubmit = vi.fn();
    render(
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Input kind="text" aria-label="Trip" />
        <Input kind="text" aria-label="Hotel" />
      </form>,
    );
    const u = user();
    await u.click(screen.getByLabelText('Trip'));
    expect(screen.getByLabelText('Trip').getAttribute('enterkeyhint')).toBe('next');
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByLabelText('Hotel'));
    expect(screen.getByLabelText('Hotel').getAttribute('enterkeyhint')).toBe('done');
    await u.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('submits through the form’s default button, and not at all while that button is disabled', async () => {
    const onSubmit = vi.fn();
    function Folder() {
      const [name, setName] = useState('');
      return (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit((e.nativeEvent as SubmitEvent).submitter?.textContent);
          }}
        >
          <Input kind="text" aria-label="Folder name" enterKeyHint="done" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" disabled={!name.trim()}>
            Create
          </button>
        </form>
      );
    }
    render(<Folder />);
    const u = user();
    await u.click(screen.getByLabelText('Folder name'));
    await u.keyboard('{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    await u.keyboard('Drills{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('Create');
  });

  it('"done" outside a form puts the keyboard away', async () => {
    render(<Input kind="numeric" aria-label="Putts" enterKeyHint="done" />);
    const u = user();
    await u.click(screen.getByLabelText('Putts'));
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(document.body);
  });

  it('a note’s Return starts a new line and submits nothing', async () => {
    const onSubmit = vi.fn();
    function Notes() {
      const [v, setV] = useState('');
      return (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <Textarea kind="notes" aria-label="Notes" value={v} onChange={(e) => setV(e.target.value)} />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<Notes />);
    const u = user();
    await u.click(screen.getByLabelText('Notes'));
    await u.keyboard('Line one{Enter}Line two');
    expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).value).toBe('Line one\nLine two');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('leaves Return to a caller that handles it: preventDefault, or moving focus itself', async () => {
    const onSubmit = vi.fn();
    render(
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Input kind="email" aria-label="Chips" enterKeyHint="send" onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
        <Input
          kind="numeric"
          aria-label="Hole 1"
          onKeyDown={(e) => {
            if (e.key === 'Enter') (document.querySelector('[aria-label="Hole 3"]') as HTMLElement).focus();
          }}
        />
        <Input kind="numeric" aria-label="Hole 2" />
        <Input kind="numeric" aria-label="Hole 3" />
      </form>,
    );
    const u = user();
    await u.click(screen.getByLabelText('Chips'));
    await u.keyboard('{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('Chips'));
    await u.click(screen.getByLabelText('Hole 1'));
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByLabelText('Hole 3'));
  });

  it('does nothing while a keyboard is still composing, or with Shift', () => {
    render(
      <>
        <Input kind="text" aria-label="Kana" />
        <Input kind="text" aria-label="After" />
      </>,
    );
    const el = screen.getByLabelText('Kana');
    el.focus();
    fireEvent.keyDown(el, { key: 'Enter', isComposing: true });
    expect(document.activeElement).toBe(el);
    fireEvent.keyDown(el, { key: 'Enter', keyCode: 229 });
    expect(document.activeElement).toBe(el);
    fireEvent.keyDown(el, { key: 'Enter', shiftKey: true });
    expect(document.activeElement).toBe(el);
    fireEvent.keyDown(el, { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByLabelText('After'));
  });

  it('every field of a kit form declares its keyboard', () => {
    render(<Form onSubmit={() => {}} />);
    expect(expectDeclaredKeyboards()).toHaveLength(3);
  });
});

describe('Return on a desk (fine pointer, hardware keyboard): the browser’s own Enter', () => {
  it('is not a touch keyboard', () => {
    expect(touchKeyboard()).toBe(false);
  });

  it('Enter in a field reading "next" submits a form with a submit button once, and does not move', async () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} submitButton />);
    const u = user();
    await u.click(screen.getByLabelText('Name'));
    expect(screen.getByLabelText('Name').getAttribute('enterkeyhint')).toBe('next');
    await u.keyboard('Theo{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByLabelText('Name'));
  });

  it('Enter on a field reading "done" submits once through the browser, not twice', async () => {
    const onSubmit = vi.fn();
    render(<Form onSubmit={onSubmit} submitButton />);
    const u = user();
    await u.click(screen.getByLabelText('Note'));
    await u.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('the primitive leaves the keydown alone, so the browser’s default (implicit submission) runs', () => {
    render(<Form onSubmit={vi.fn()} />);
    const name = screen.getByLabelText('Name');
    name.focus();
    const keydown = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    name.dispatchEvent(keydown);
    expect(keydown.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(name);
  });

  it('a note still takes a new line', async () => {
    const onSubmit = vi.fn();
    function Notes() {
      const [v, setV] = useState('');
      return (
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
          <Textarea kind="notes" aria-label="Notes" value={v} onChange={(e) => setV(e.target.value)} />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<Notes />);
    const u = user();
    await u.click(screen.getByLabelText('Notes'));
    await u.keyboard('Wedges{Enter}Putter');
    expect((screen.getByLabelText('Notes') as HTMLTextAreaElement).value).toBe('Wedges\nPutter');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

// KB-5 (owner pick, 3 Dec 2026): a box whose Return adds a line opts into the app's accessory bar (its Done key).
describe('Textarea · the app’s Done bar (KB-5)', () => {
  it('a notes box opts in; a field whose Return does something else does not', () => {
    const { container } = render(
      <form>
        <Textarea kind="notes" aria-label="Notes" />
        <Textarea kind="message" aria-label="Message" />
        <Textarea kind="text" aria-label="Prose" />
        <Textarea kind="notes" enterKeyHint="send" aria-label="Sent note" />
      </form>,
    );
    const attr = (name: string) => (container.querySelector(`[aria-label="${name}"]`) as HTMLTextAreaElement).hasAttribute(KEYBOARD_DONE_BAR_ATTR);
    expect(attr('Notes')).toBe(true);
    expect(attr('Message')).toBe(false);
    expect(attr('Prose')).toBe(false);
    expect(attr('Sent note')).toBe(false);
  });
});
