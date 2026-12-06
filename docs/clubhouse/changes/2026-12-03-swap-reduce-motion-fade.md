# Shared — Changelog

## 2026-12-03 — Swap crossfades over 180 ms under Reduce Motion (MO-8 owner call)

```text
Design package: motion options 2026-12-03 (motion-2), MO-8 option A; owner approval for Swap's Reduce Motion
PR/commit:      agent/motion-coach
Contract IDs:   none new (catalog rows whose How is Swap now say so)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ui/Swap.tsx` reads `useChMotionMode`: motion on keeps the settle and the slide; under the OS Reduce Motion setting
  both copies crossfade over the quick beat (180 ms) on ease-out, opacity only, and nothing below glides; Animations off
  swaps at once, as before. `swapVariants(mode, kind)` is exported for the tests.
- `useChMotionMode`'s doc names Swap among its readers.
- The catalog rows that said a Swap is "instant with reduced motion" (CH-2670, CH-3603, CH-4602, CH-4603, CH-5603,
  CH-6604 to CH-6606, CH-7605, CH-7606, CH-10603, CH-11604, CH-14603) now say the 180 ms crossfade, instant with
  Animations off.

### Why

The written rule (MOTION-AND-VISUAL 3.11; DESIGN_LANGUAGE §3, "crossfades become opacity only over CH_FADE_MS") says
what travels becomes a 180 ms fade under Reduce Motion; Swap was instant in code. The owner chose the written rule.

### Verification

- `ui/__tests__/swap-reduce-motion.test.tsx` (new): the variants in each mode, and that nothing below glides under
  Reduce Motion or Animations off. `Swap-height.test`, the motion gate, `reduced-motion.test`, every test that renders a
  Swap consumer and every test that mocks `reduced-motion` pass.
