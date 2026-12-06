# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Motion lane 5: desktop polish (palette, dialog origin, rail fold, hover peek, hovers)

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 5, section 5.5; decisions in its section 11)
PR/commit:      agent/motion-l5
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- **Palette (F5, decision 1).** `Modal` takes `pop="palette"`: the panel pops from 0.98 and clear over
  `--ch-dur-palette` (100 ms) on the iOS curve (`controls.css`), its dim comes up with it over `CH_PALETTE_MS`
  (`useDialogLifetime`'s `scrimInMs`), and it leaves over 110 ms on ease-out as before. The field and rows never animate;
  focus stays in the field. The panel carries `ch-cmd-panel` and the dialog `ch-cmd-dialog`, the classes the e2e motion
  judge accepts the 100 ms beat on. Reduce Motion keeps the 180 ms opacity fade (the judge's one reduced fade).
- **A dialog grows from its trigger.** `lib/dialog-origin.ts` (new): on open, a desk `Modal` or `FormSheet` sets its
  panel's `transform-origin` under the control just pressed (`chDialogTrigger`, a press under 1 s old, never a merely
  focused control), held within half the panel's size of its edges; a shortcut opens it from its centre. `ch-pop` is now a
  pure `scale(0.96)` (it was `translateY(8px) scale(0.98)`), so the panel's centre holds still for the measurement. The
  palette and alerts open from their centre. Reduce Motion and Animations off set no origin. With Animations off a
  dialog's dim is up in the same frame as its panel (no two-frame hold, no inline fade). The 180 ms ease-out exit is
  Lane 2's change to the same file.
- **Rail fold.** Folding, the words, brand word, avatar and group rule leave over the press beat (110 ms) on ease-out;
  opening, they arrive over the quick beat (180 ms) on the iOS curve. The chevron turns over the quick beat; the count
  settles after the press beat. The sidebar's width still snaps (MOT-11); only transform and opacity move. The foot's
  rule no longer transitions its border colour. A FLIP of the page was weighed and left out (`lib/rail-fold.ts`): the
  card's own edge would still jump, a transform on `#ch-content` would displace every fixed element a page draws inside
  it for the length of the glide, and the sticky glass top bar would disagree with the content or repaint its blur.
- **Hover peek.** `PeekTarget`'s hover card opens after hover intent: a fine pointer resting 350 ms (the wait restarts
  while the pointer travels more than 3 px), only under `(hover: hover) and (pointer: fine)`. It fades in rising 4 px over
  180 ms on the iOS curve and fades out over 110 ms on ease-out (`chHoverCardMotion`, no scale). Keyboard focus
  (`:focus-visible`) still opens it after 600 ms.
- **Hovers.** Sidebar rows, the team switch, the account key and the roster's desk rows light in the first frame and let
  go over about 150 ms (`calc(var(--ch-dur-press) * 1.4)`, the lift's out beat) on ease-out, gated to
  `(hover: hover) and (pointer: fine)`. The account key's wash is an opacity layer (`.ch-identity::before`), not an
  animated box-shadow. The team switcher's options stay instant both ways, as a menu's do. No focus ring animates.
- **F4.** `--ch-ease-vt-out` is ease-out (Lane 1); nothing in these files overrides it.

### Tests

`lib/__tests__/dialog-origin.test.tsx`, `ui/__tests__/hovercard-intent.test.tsx`,
`shell/command/__tests__/palette-motion.test.ts`; `shell/__tests__/rail-fold-css.test.ts` now pins 110 out and 180 in.

### Why

Owner, 3 Dec 2026: "Apple quality. Smooth and buttery… intentional and alive." Motion audit
`~/helm-audit-runs/2026-12-03-motion-audit/REPORT.md` section 5.5 and Lane 5.
