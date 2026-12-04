# Clubhouse (cross-page) — Changelog

## 2026-12-03 — Switches tick in Safari; reading text past XXL; Bold Text in the app (NA-8, NA-9)

```text
Design package: native-feel picks NA-8, NA-9 (owner, 2026-12-03, option A each)
PR/commit:      agent/native-picks
Contract IDs:   none new (F-0014 / CR-03's XXL cap lifted for reading text only)
Actions:        none
Data impact:    none
Held items:     Bold Text needs an App Store build (GolfBridgeViewController.swift)
```

### Changed

- `ui/Switch.tsx`, `styles/controls.css`: on the web, with Haptics on, the
  switch's input takes WebKit's `switch` attribute after mount, so iOS 18
  Safari plays its selection haptic. Never in the app (the Capacitor tick
  fires there). The drawn track stays (`appearance: none`); elsewhere the
  attribute does nothing. This leans on WebKit behaviour Apple ships but does
  not document as an API.
- `lib/type-scale.ts`, `lib/dynamic-type.ts`, `shell/TypeScaleScript.tsx`,
  `styles/tokens.css`: a second scale, `--ch-type-scale-read` (to AX3, 40/17),
  drives the reading roles (headline, body, callout, footnote, caption) through
  `--ch-type-k-read`. The bars, dock, strip and sidebar re-declare those roles
  on the XXL-capped scale, and figures and the numbered steps stay on it.
- `ios/App/App/GolfBridgeViewController.swift`, `styles/tokens.css`: the app
  mirrors iOS Bold Text as `html[data-bold-text]` (the Reduce Transparency
  pattern), and on the phone every text role steps up a weight under it.

### Why

- Owner picks NA-8 and NA-9.

### Verification

- `ui/__tests__/switch-safari-haptic.test.tsx`, `__tests__/type-scale-script.test.tsx`
  (the boot script and the hook agree on both scales), `__tests__/bold-text-bridge.test.ts`,
  `__tests__/dynamic-type.test.tsx`, `__tests__/look-feel-pass-css.test.ts`.
  Not seen on a device: the Safari switch haptic needs an iPhone on iOS 18,
  the accessibility sizes need a phone set to AX1 to AX5, and Bold Text needs
  an App Store build.
