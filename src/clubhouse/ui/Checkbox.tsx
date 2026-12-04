'use client';

import { Check, Minus } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { haptic } from '../lib/haptics';

/**
 * A real checkbox (keyboard, form semantics and screen readers for free) with
 * the design system's 18px green box drawn over it. The label is the whole
 * row, so the hit area is the row, not the box.
 *
 * `indeterminate` is the mixed state of a box that stands for several (All players, when some are ticked), as React
 * Aria's Checkbox has it: the browser's own `indeterminate`, so VoiceOver says "mixed", drawn as a dash. A press checks
 * it, and the caller decides what follows (audit 2026-12-03, V1-V2).
 */
export function Checkbox({
  id,
  checked,
  onChange,
  children,
  disabled,
  className,
  describedBy,
  invalid,
  indeterminate = false,
}: {
  /** Some of what it stands for is ticked: read as mixed and drawn as a dash, whatever `checked` says. */
  indeterminate?: boolean;
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  children?: ReactNode;
  disabled?: boolean;
  className?: string;
  describedBy?: string;
  invalid?: boolean;
}) {
  // GES-17: the check draws in only when the person ticks it, never on first paint.
  const [drew, setDrew] = useState(false);
  // The mixed state is a DOM property, not an attribute; it is set on the box's input after every render, because a press
  // clears it in the browser whether or not the caller changes anything.
  const row = useRef<HTMLLabelElement>(null);
  useLayoutEffect(() => {
    const input = row.current?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (input && input.indeterminate !== indeterminate) input.indeterminate = indeterminate;
  });
  const lit = checked || indeterminate;
  return (
    <label ref={row} className={['ch-check', disabled && 'is-disabled', className].filter(Boolean).join(' ')}>
      <input data-ctl="CTL-P000-001"
        id={id}
        type="checkbox"
        className="ch-check__input"
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          haptic('select');
          setDrew(e.target.checked);
          onChange(e.target.checked);
        }}
      />
      <span className={'ch-check__box' + (lit ? ' is-on' : '') + (indeterminate ? ' is-mixed' : '')} aria-hidden="true">
        {indeterminate ? (
          <Icon icon={Minus} size={13} />
        ) : checked && (
          // A left-to-right reveal by two opposite transforms (the window moves in, the mark holds still): only transform
          // animates, so it stays on the compositor (motion rule), and it reads as the check being drawn.
          <span className="ch-check__draw" data-draw={drew || undefined}>
            <span className="ch-check__ink">
              <Icon icon={Check} size={13} />
            </span>
          </span>
        )}
      </span>
      {children}
    </label>
  );
}
