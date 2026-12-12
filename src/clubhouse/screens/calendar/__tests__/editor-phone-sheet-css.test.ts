import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Owner, 6 Dec 2026: Calendar's New event editor takes the whole page on a phone and reads at the phone's type roles.
// This pins the rules by their source, since a phone sheet can't be laid out in jsdom.
const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/calendar.css'), 'utf8');
const start = css.indexOf('/* Editor, on the phone');
const block = css.slice(start, css.indexOf('/* Editor */\n.ch-ed {'));

describe('Calendar: the event editor on a phone', () => {
  it('has its own phone block', () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toMatch(/@media \(max-width: 820px\)/);
  });
  it('fills the screen below the status bar, and still shrinks above the keyboard', () => {
    expect(block).toMatch(/\.ch-modal\.ch-ed-sheet > \.ch-modal__panel \{[^}]*--ch-modal-max-h: calc\(100dvh - env\(safe-area-inset-top, 0px\)\);[^}]*height: var\(--ch-modal-max-h\)/);
    // The panel's rule out-ranks the shared keyboard rule (`body.keyboard-open .ch-modal__panel`), so it carries its own.
    expect(block).toMatch(/body\.keyboard-open \.ch-root \.ch-modal\.ch-ed-sheet > \.ch-modal__panel \{[^}]*var\(--keyboard-height/);
  });
  it('sizes only its own panel: a date or time picker opened inside it keeps every sheet’s 92dvh cap', () => {
    // The picker's sheet is a Modal portalled into this dialog, so a descendant `.ch-modal__panel` rule would stretch it too.
    expect(block).not.toMatch(/\.ch-ed-sheet \.ch-modal__panel/);
  });
  it('reads at the phone roles: no pixel font sizes, no numeric type steps', () => {
    expect(block).not.toMatch(/font-size:\s*\d/);
    expect(block).not.toMatch(/var\(--ch-type-\d+/);
    for (const m of block.matchAll(/\bfont:\s*([^;]+);/g)) expect(m[1]).toMatch(/var\(--ch-type-(title|body|callout)\)/);
  });
  it('puts the note above two full-size keys', () => {
    expect(block).toMatch(/\.ch-modal__foot \{[^}]*display: grid/);
    expect(block).toMatch(/\.ch-ed__note \{[^}]*grid-column: 1 \/ -1/);
    expect(block).toMatch(/\.ch-modal__foot \.ch-btn \{[^}]*min-height: calc\(52 \* var\(--ch-type-k\)\)/);
  });
  it('lays the six types out as a 3 x 2 grid of 48-high keys', () => {
    expect(block).toMatch(/\.ch-ed__types \.ch-seg \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    expect(block).toMatch(/\.ch-ed__types \.ch-seg__b \{[^}]*height: calc\(48 \* var\(--ch-type-k\)\)/);
  });
});
