import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { useEffect, useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Article XVII (component behaviour audit, 3 Dec 2026), dialog rows. References: Radix Dialog (outside dismissal is decided
 * on pointer-down; Escape; focus return), React Aria Modal (inert page, scroll lock), Floating UI useDismiss (a portaled
 * child is not outside). Matrix rows D1-D12.
 */

const phone = vi.hoisted(() => ({ on: true }));
vi.mock('../../lib/use-phone', () => ({ useChPhone: () => phone.on }));
vi.mock('../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn() }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: true, updatePreferences: vi.fn() }) }));

import '../../__tests__/dialog-polyfill';
import { ActionSheet, FormSheet, ListSheet } from '../FormSheet';
import { Menu } from '../Menu';
import { Modal } from '../Modal';
import { PeekTarget } from '../Peek';
import { ToastProvider, useToast } from '../Toast';

beforeAll(() => {
  if (typeof window.PointerEvent === 'undefined') {
    class FakePointer extends MouseEvent {
      pointerType: string;
      isPrimary: boolean;
      pointerId: number;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerType = init.pointerType ?? 'mouse';
        this.isPrimary = init.isPrimary ?? true;
        this.pointerId = init.pointerId ?? 1;
      }
    }
    (window as unknown as { PointerEvent: typeof FakePointer }).PointerEvent = FakePointer;
  }
});
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  await act(async () => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  vi.useRealTimers();
  phone.on = true;
});

/** A text selection that starts on the sheet's words and is let go over the dim: the browser's click lands on the <dialog>. */
function dragOut(from: Element, dialog: Element) {
  fireEvent.pointerDown(from, { button: 0 });
  fireEvent.pointerUp(dialog, { button: 0 });
  fireEvent.click(dialog);
}
/** A real tap on the dim: down and up on the <dialog> itself (its ::backdrop). */
function tapBackdrop(dialog: Element) {
  fireEvent.pointerDown(dialog, { button: 0 });
  fireEvent.pointerUp(dialog, { button: 0 });
  fireEvent.click(dialog);
}
const escape = (dialog: Element) => act(() => void dialog.dispatchEvent(new Event('cancel', { cancelable: true })));

function Closer({ kind, busy = false }: { kind: 'modal' | 'form' | 'list' | 'action'; busy?: boolean }) {
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  if (kind === 'modal')
    return (
      <Modal open={open} onClose={close} title="Term dates" busy={busy}>
        <p>Pick the first day of term</p>
      </Modal>
    );
  if (kind === 'form')
    return (
      <FormSheet open={open} onClose={close} title="Edit player" onAction={() => {}} busy={busy}>
        <p>Pick the first day of term</p>
      </FormSheet>
    );
  if (kind === 'list')
    return (
      <ListSheet open={open} onClose={close} title="Alerts">
        <p>Pick the first day of term</p>
      </ListSheet>
    );
  return <ActionSheet open={open} onClose={close} title="Delete this round?" message="Pick the first day of term" actions={[{ label: 'Delete round', onClick: () => {} }]} busy={busy} />;
}
const dialogOf = (kind: 'modal' | 'form' | 'list' | 'action') =>
  (kind === 'action' ? screen.getByRole('alertdialog') : screen.getByRole('dialog')) as HTMLDialogElement;
const isOpen = (d: HTMLDialogElement) => d.hasAttribute('open');

describe('outside dismissal is decided on pointer-down (D1-D2, Radix Dialog)', () => {
  it.each(['modal', 'form', 'list', 'action'] as const)('D1 %s: a press that starts inside and ends on the dim does not close it', (kind) => {
    render(<Closer kind={kind} />);
    const dialog = dialogOf(kind);
    dragOut(screen.getByText('Pick the first day of term'), dialog);
    expect(isOpen(dialog)).toBe(true);
  });

  it.each(['modal', 'form', 'list', 'action'] as const)('D2 %s: a press that starts and ends on the dim closes it', (kind) => {
    render(<Closer kind={kind} />);
    const dialog = dialogOf(kind);
    tapBackdrop(dialog);
    expect(screen.queryByText('Pick the first day of term')).toBeNull();
  });
});

describe('Escape (D3-D4)', () => {
  it.each(['modal', 'form', 'list', 'action'] as const)('D3 %s: Escape closes it', (kind) => {
    render(<Closer kind={kind} />);
    escape(dialogOf(kind));
    expect(screen.queryByText('Pick the first day of term')).toBeNull();
  });

  it.each(['modal', 'form', 'action'] as const)('D4 %s: busy, Escape, the dim and a drag do not close it', (kind) => {
    render(<Closer kind={kind} busy />);
    const dialog = dialogOf(kind);
    escape(dialog);
    tapBackdrop(dialog);
    expect(screen.getByText('Pick the first day of term')).toBeTruthy();
  });
});

describe('focus, the page behind and its scroll (D5-D7, React Aria Modal)', () => {
  it('D5 opens on the top layer as a modal (showModal: the browser makes the page inert and traps Tab), said as aria-modal', () => {
    const spy = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    render(<Closer kind="modal" />);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(dialogOf('modal')).toHaveAttribute('aria-modal', 'true');
    spy.mockRestore();
  });

  it('D6 focus moves into it as it opens and back to the opener as it closes (with modal-focus-return.test.tsx)', () => {
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Modal open={open} onClose={() => setOpen(false)} title="Term dates">
            <p>Body</p>
          </Modal>
        </>
      );
    }
    render(<Opener />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
    escape(dialog);
    act(() => vi.runOnlyPendingTimers());
    expect(document.activeElement).toBe(opener);
  });

  it('D7 the page behind is locked while it is open and given back after', () => {
    function Toggle() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <Modal open={open} onClose={() => setOpen(false)} title="Term dates">
            <p>Body</p>
          </Modal>
        </>
      );
    }
    render(<Toggle />);
    expect(document.body.style.position).toBe('fixed');
    escape(screen.getByRole('dialog'));
    act(() => vi.runOnlyPendingTimers());
    expect(document.body.style.position).toBe('');
  });
});

describe('a portaled child is not outside (D8-D9, Floating UI useDismiss)', () => {
  it('D8 a menu opened inside a sheet is drawn inside it, and picking from it leaves the sheet open', () => {
    // On the desk a pick runs at once (on the phone it waits for the menu's own Back entry: menu-back-and-tip.test.tsx).
    phone.on = false;
    const pick = vi.fn();
    function WithMenu() {
      const [open, setOpen] = useState(true);
      return (
        <div className="ch-root" data-ui="clubhouse">
          <Modal open={open} onClose={() => setOpen(false)} title="Term dates">
            <Menu label="More" items={[{ label: 'Duplicate', onSelect: pick }]} trigger={(t) => <button type="button" {...t}>More</button>} />
          </Modal>
        </div>
      );
    }
    render(
      <LazyMotion features={domAnimation}>
        <WithMenu />
      </LazyMotion>,
    );
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const item = screen.getByRole('menuitem', { name: 'Duplicate' });
    expect(dialog.contains(item)).toBe(true);
    fireEvent.pointerDown(item, { button: 0 });
    fireEvent.mouseDown(item);
    fireEvent.click(item);
    expect(pick).toHaveBeenCalledTimes(1);
    expect(isOpen(dialog)).toBe(true);
  });

  it('D9 a toast raised while a sheet is open is drawn inside it, and pressing it leaves the sheet open', () => {
    function WithToast() {
      const toast = useToast();
      const [open, setOpen] = useState(true);
      useEffect(() => toast({ title: 'Saved the term' }), [toast]);
      return (
        <Modal open={open} onClose={() => setOpen(false)} title="Term dates">
          <p>Body</p>
        </Modal>
      );
    }
    render(
      <LazyMotion features={domAnimation}>
        <ToastProvider>
          <WithToast />
        </ToastProvider>
      </LazyMotion>,
    );
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    const toast = screen.getByText('Saved the term');
    expect(dialog.contains(toast)).toBe(true);
    fireEvent.pointerDown(toast, { button: 0 });
    fireEvent.pointerUp(toast, { button: 0 });
    fireEvent.click(toast);
    expect(isOpen(dialog)).toBe(true);
  });
});

describe('a sheet always has a visible way to close it (D10-D11, WCAG 2.5.7)', () => {
  it.each([
    ['modal', 'Close'],
    ['form', 'Cancel'],
    ['list', 'Done'],
    ['action', 'Cancel'],
  ] as const)('D10 %s shows %s', (kind, name) => {
    render(<Closer kind={kind} />);
    expect(screen.getByRole('button', { name })).toBeTruthy();
  });

  it('D11 the press peek has a Close for VoiceOver and the keyboard, not only a tap on the dim', () => {
    render(
      <LazyMotion features={domAnimation}>
        <PeekTarget label="Theo Marchetti" card={() => <p>Card</p>} actions={[{ label: 'Message', onSelect: () => {} }]}>
          <button type="button">Theo Marchetti</button>
        </PeekTarget>
      </LazyMotion>,
    );
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Theo Marchetti' }), { pointerType: 'touch', isPrimary: true, clientX: 4, clientY: 4 });
    act(() => vi.advanceTimersByTime(1000));
    fireEvent.pointerUp(window, { pointerType: 'touch' });
    act(() => vi.runOnlyPendingTimers());
    const peek = document.querySelector('dialog.ch-peek') as HTMLDialogElement;
    expect(isOpen(peek)).toBe(true);
    const close = Array.from(peek.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === 'Close' || b.textContent === 'Close');
    expect(close).toBeTruthy();
    fireEvent.click(close!);
    expect(peek.querySelector('.ch-peek__panel')).toBeNull();
  });
});
