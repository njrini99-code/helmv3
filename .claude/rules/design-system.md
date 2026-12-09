---
paths:
  - "src/app/golf/**"
  - "src/app/baseball/**"
  - "src/components/baseball/**"
  - "src/components/fairway/**"
  - "src/components/golf/**"
  - "src/styles/**"
  - "src/app/**/*.css"
---

## Design System

UI quality bar: `docs/design/UI_CONSTITUTION.md` (the owner's UI Constitution; code cites its articles, e.g. "Article XVII"). Read the article that covers what you are building.

**Fairway is the design system for the existing Fairway dashboards.**
Clubhouse is a separate tree: `src/clubhouse/**` and its flagged route
integration follow `src/clubhouse/AGENTS.md` and `.claude/rules/clubhouse.md`,
with `--ch-*` tokens and Clubhouse primitives. The Fairway styling, font,
motion and primitive rules below do not apply to a Clubhouse render. `src/lib/redesign/flag.ts`
`isRedesignEnabled()` is hardcoded `return true` — on in every environment
including prod. The old GolfDashboardShell/GolfSidebar
fork and its `glass-standard`/`cream-100`/`warm-*` visual language are
retired under `src/app/golf/(dashboard)/` — don't reintroduce them.

> Source of truth: `src/styles/design-tokens.css` (`--fw-*` custom
> properties) bridged into Tailwind via `tailwind.config.ts`
> (`bg-canvas`/`bg-surface`/`text-text-primary`/`rounded-card`/
> `shadow-soft` etc.). If this doc and the tokens disagree, tokens win.

### Primitives (`src/components/fairway`)
`Surface`/`Inset`/`Elevated` (`surfaces/`, THE card — `bg-surface` +
`rounded-card` + border-subtle *or* `shadow-soft`, never both, no forced
min-height) · `InstrumentPanel`/`Readout` (`instrument/`, dense metric
displays) · `Segmented` (`controls/segmented.tsx`, THE tab-switcher — style once
here) · `ViewHeader` (`view-header/`) ·
`EmptyState`/`InsufficientData` (`feedback/`, never hand-roll a raw
"No X yet" line) · `InlineNotice` · `ModalShell`/`Sheet` (`overlays/`,
the ONE modal / ONE slide-over) · `ConfirmAlert` (`overlays/`, THE golf
confirm on ModalShell/Sheet; same props as `ui/confirm-dialog`, which stays
for Baseball only) · `Skeleton` (`feedback/Skeleton.tsx` —
`loading.tsx` must shape-match its page's real Fairway first paint;
see `stats/loading.tsx` for the bar).

### Type roles + banned classes
`font-fw-display`/`font-fw-sans`/`font-fw-mono` all resolve to the system SF
Pro stack on golf (no web font); numerals use `tabular-nums`, lining figures,
no slashed zero. Banned in golf-dashboard surfaces: raw `red-*`/`amber-*`/
`rose-*`/`violet-*`, `glass-*`, new `cream-*`/`warm-*`. **Legacy
exception**: `src/components/ui/skeleton.tsx`
(`GenericPageSkeleton`/`DetailPageSkeleton`/`FormPageSkeleton`) is still
correctly used by non-golf routes (admin, auth, baseball, onboarding) —
don't import it for new golf `loading.tsx` files.

### Contrast + green roles
Green is the contrasting colour: `text-accent-ink` for green text,
`bg-accent-fill` + `text-text-on-accent-fill` for the primary action,
`bg-accent-wash` + `text-accent-ink` for a selected segment, `border-border-control`
for control edges, `text-fw-warning-text` for amber ink. No `/NN` or `opacity-NN`
on text. `helm/no-low-contrast-text` (golf lint) and
`src/test/static/fairway-token-contrast.test.ts` enforce AA.

### Golf scoping (golf changes never restyle Baseball / Lift Lab)
`<html data-helm-sport="golf">` (ThemeScript) scopes golf-only CSS; `hover:` is
the `golfHoverVariant` plugin. Baseball/lifting layouts inject
`LEGACY_SPORT_TOKENS_CSS`. Shared Fairway primitives change via opt-in props
(e.g. `FairwayTopBar` `backLink`), not defaults. `src/components/golf/calendar/**`
renders in Baseball and stays on legacy scales.

### Motion + haptics (golf)
`useReducedMotionGuard()` + tokens from `src/lib/coachhelm/v3/motion.ts`;
`haptic(...)` from `@/lib/haptics` (raw `useReducedMotion`/`triggerHaptic` are
lint errors on golf paths). Data renders final on mount: no count-up or draw-on.
One exception (owner): CoachHelm chat visuals that arrive in a LIVE
answer rise in and draw on (spec in
`docs/architecture/coachhelm-visual-playbook.md`); restored threads and
reduced motion still render final, and numbers are never counted up.

### Hard-won invariants
- Never nest interactive children inside a `BentoCell` with `onOpen` —
  the whole cell is one `<button>`; a nested button/link is invalid
  HTML and a hydration-crash class.
- CoachHelm motion: always `useReducedMotionGuard()`
  (`src/lib/coachhelm/v3/motion.ts`) with initial-prop gating
  (`initial={prefersReducedMotion ? false : {...}}`), never raw
  `useReducedMotion()` (returns `null` pre-hydration → #418 mismatch).
- Select/Combobox popups inside a `ModalShell` portal into the dialog;
  z-index goes on the **Positioner**, not the Popup — the Popup is
  `position: static` so z-index there does nothing, and options mount
  in the DOM but paint invisibly below the dialog.
- Escape closes popup-then-dialog, one level per keypress —
  `ModalShell`'s `handleContentEscapeKeyDown` stops Radix's dialog-level
  Escape from swallowing the open popup's own Escape.
- Two z-index ladders, not interchangeable: `--fw-z-*` in
  `design-tokens.css` (current) vs. a second ladder in
  `src/styles/tokens.css` — a `z-modal` class doesn't reliably mean the
  Fairway ladder's `--fw-z-modal`; check which token file backs it.

### Quality Bar
Apple-grade premium polish: dense, even, honest empty states (no
full-screen monolith cards on mobile), accessible, server components
by default, reduced-motion-safe animation.

---
