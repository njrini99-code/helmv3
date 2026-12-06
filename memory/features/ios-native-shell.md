# Feature: iOS Native Shell

## Status

- active

## Current State

Verified 2026-08-26 against the shipped 2.0 (build 9) binary and current code.

The iPhone app is a Capacitor 8 shell (`ios/App`, SPM via `CapApp-SPM`, no
CocoaPods) that renders the deployed web app from
`https://www.helmsportslabs.com/golf/dashboard` (`capacitor.config.ts`).
Business logic lives in the web layer; the native layer owns platform
integration only. Because old binaries run new web code indefinitely, every
native feature the web calls must be capability-detected — that contract is
`src/lib/native/capabilities.ts` (`getNativeAppInfo()` /
`hasNativeCapability()`, gated on the installed CFBundleVersion via
`@capacitor/app`). A capability's min-build entry lands in the same PR as the
native code that ships it; the map is empty at build 9.

Native surface today:

- **Shell**: `GolfBridgeViewController.swift` (scoped WKWebView disk/memory
  cache clear on launch — cookies/session untouched; body-level safe-area
  padding deliberately avoided), `AppDelegate`/`SceneDelegate` lifecycle,
  storyboard splash with light + dark variants token-matched to
  `--fw-color-canvas` (2026-08-26).
- **Identity**: portrait-only iPhone (Info.plist, intentional restriction
  2026-08-26), app icon with Default/Dark/Tinted variants, associated
  domains for universal links (apex + www), `aps-environment=production`.
- **Haptics**: `@capacitor/haptics` behind `triggerHaptic()`
  (`src/lib/utils/capacitor.ts`, honors the user preference for all callers)
  and the semantic layer `src/lib/fairway/haptics.ts` (`fwHaptic`). Wired at
  primitives: Button → light, Segmented → selection, bottom-nav tabs →
  selection.
- **Push**: `src/lib/utils/push-registration.ts` park-then-flush token state
  machine (persistence deferred until an authenticated session), value-first
  pre-prompt src/components/golf/PushPermissionSoftAsk.tsx (was removed with Fairway, 2026-11-14), deep links
  validated by `isSafeInternalPath`. Clubhouse has its own ask
  (`src/clubhouse/shell/PushAsk.tsx`, CH-1911) on the same shared functions
  and the same stored answer, and a Settings row for the app's push
  (`useNativePush`, CH-8902/CH-8903) that reads `nativePushPermission` and
  opens the app's page in iOS Settings (`openNativeAppSettings`,
  `app-settings:`, which Capacitor's navigation handler passes to iOS).
  Spec: `docs/clubhouse/phone/push-opt-in.md`.
- **Theme/status bar**: `CapacitorProvider.tsx` syncs the native status bar
  to the app theme reactively.

In code for the build-10 binary (2.1 arc, unshipped until that build
uploads): `HelmHapticsPlugin.swift` (Core Haptics signature patterns
helmCommit/helmReject/helmMilestone; app-local plugin registered in
`GolfBridgeViewController.capacitorDidLoad`) with the web bridge
`src/lib/native/helm-haptics.ts` (`playHelmSignature`, preference + capability
+ hardware gated, stock-grammar fallback). Pattern curves await the owner's
physical-device feel pass before any product flow wires them (§13/§72).
Still planned: badge bridge, notification categories/actions, active-round
Live Activity — each gated behind a capability entry when its binary lands. Release process:
`ios/appstore/RELEASE_CANDIDATE_2.0-9.md`; audit:
`docs/audits/IOS_PREMIUM_NATIVE_AUDIT_2026-08-25.md`.

## Clubhouse in the shell (2026-09-29)

The Clubhouse UI (`src/clubhouse/`, behind its feature flag in `config/feature-flags.yml`) is web code in
the same shell and inherits everything `CapacitorProvider` sets up in the root
layout. Its frame (`ClubhouseShell`) mounts `NativeSwipeBackBridge` itself,
because it does not render the Fairway dashboard shell; its sheets report open
with `data-state="open"` or `<dialog open>`. Its sign-out calls
`teardownDeviceTokenOnSignOut()` first, like Fairway's. Phone work is iPhone
only; the guide is `docs/clubhouse/MOBILE.md`.

Local device testing: `npm run ios:dev` sets `CAP_SERVER_URL` (http, this Mac
or the local network only; `capacitor.config.ts` throws otherwise) for one
`cap run ios`, then restores the tracked native files. The tracked
`ios/App/App/capacitor.config.json` must carry the production URL with
`cleartext: false`; `src/test/lib/capacitor-config.test.ts` pins it.

## Proxy contract for the native user agent (2026-09-17)

`src/proxy.ts` redirects a `HelmSportsLabsApp` request for any non-app path to
`/golf/login` (App Store 3.1.1). That redirect must skip the app-shell
resources the web view loads from the origin root — `/sw.js`,
`/manifest.json`, `/offline.html`, the Sentry tunnel `/monitoring`, and any
path with a file extension. From 2026-07-01 to 2026-09-17 it did not, so
the service worker script and manifest answered 307 for the app and WebKit
dropped them: the iOS app ran with no service worker, no manifest and no
offline page. `src/test/proxy-middleware.test.ts` pins the exemption.

## A warm page function for the app's first screen

Every page is served by one Vercel function, and no cron runs inside it, so with
few players it went idle and the app's first Home paid its boot: about 5 s, and
7.5 s and 10 s earlier, for Guilford players in the iPhone app (Dec 2026). The
`warm-pages` cron (`src/app/api/cron/warm-pages/route.ts`, every two minutes)
asks for `/warm` (`src/app/warm/page.tsx`), a dynamic page that renders nothing,
so that function keeps a booted instance. `/warm` is in the proxy's app-shell
list: no session refresh, no redirect. `src/__tests__/proxy-shell-files.test.ts`
pins it.

## Business Rules

- The web layer must degrade gracefully on every binary: no web deploy may
  hard-require a native capability the oldest supported binary lacks. Probe
  through `hasNativeCapability`, never through version sniffing elsewhere.
- The shell's navigation allowlist (non-helmsportslabs origins open
  externally) is a security boundary — do not widen it for convenience.
- The WKWebView cache clear must never touch cookies or session storage.
- All haptic paths must honor the user's haptics preference at the shared
  gate in `triggerHaptic`.
- Push tokens are persisted only after an authenticated session exists.
- The keyboard never resizes the WebView (`resize: 'ionic'` with no
  `<ion-app>`), and Mobile Safari never resizes its layout viewport. The ONLY
  keyboard contract is the pair `CapacitorProvider` publishes —
  `--keyboard-height` and `body.keyboard-open` — from native
  `keyboardWillShow/Hide`, and since 2026-09-02 from `visualViewport` on the
  web (coarse-pointer only; pinch-zoom is gated out by `scale`). Consumers:
  `<body>` pads by the keyboard height (globals.css) so a focused field on any
  page — shell or not — can be scrolled above it; a surface that lays itself out against the height
  instead (`FairwayMessages`) carries `data-fw-keyboard-aware`, which tells the
  provider's scroll-into-view to leave it alone. Contract test:
  `src/components/fairway/app-shell/__tests__/keyboard-inset.test.ts`.
- The iOS keyboard accessory bar is hidden except while a numeric, decimal or
  tel input has focus (`installNumericAccessoryBar` in
  `src/lib/utils/capacitor.ts`, installed once from `initCapacitor`), so number
  pads get a Done key. A surface can hold the bar up for every field while it
  is mounted (`pinKeyboardAccessoryBar`; Clubhouse round entry does, through
  `useRoundDoneKey`), which sets it before any focus instead of at focus time.
  A textarea gets the bar only when it opts in with `data-keyboard-done-bar`
  (`src/lib/utils/keyboard-done-bar.ts`; KB-5, owner 2026-12-03): Clubhouse's
  `Textarea` sets it on a box whose Return adds a line (`kind="notes"`), so its
  keyboard can be put away. BaseballHelm's textareas carry no such attribute
  and keep the bar-less keyboard.
  Test: `src/lib/utils/__tests__/capacitor-accessory-bar.test.ts`.
- Edge swipe-back (`allowsBackForwardNavigationGestures`) is on, except on
  the round-entry routes (`/golf/dashboard/rounds/new`, `/rounds/continue`)
  and while the page reports an open sheet or dialog through the `helmNav`
  script message (`{ overlayOpen }`, sent by
  `src/components/native/NativeSwipeBackBridge.tsx`). Both live in
  `GolfBridgeViewController.swift` (MOT-13, RE-D1); older binaries ignore the
  message. Test: `src/components/native/__tests__/NativeSwipeBackBridge.test.tsx`.
- It is also off while a Clubhouse pushed screen runs the in-page edge swipe:
  the page posts `{ webSwipe: true | false }` on the same `helmNav` handler
  (`claimWebSwipe`, `src/clubhouse/shell/edge-swipe.ts`), and the shell
  computes `!(onTrackingRoute || overlayOpen || webHandlesSwipe)`, mirrors it
  to the page as `window.__helmNativeSwipe` (`evaluateJavaScript`, plus a
  document-start `WKUserScript` replaced on each change). Every main-frame load
  (`isLoading` start and finish) and any URL outside `/golf/` drops the claim;
  on finish the shell calls `window.__helmWebSwipeResync()` so a page with a
  pushed screen up claims again. Older binaries ignore `webSwipe` and keep the
  native swipe. Contract: `docs/clubhouse/phone/shell-gestures.md` section 1.
  Tests: `src/clubhouse/shell/__tests__/edge-swipe.test.tsx`,
  `phone-shell-gestures.test.tsx`.

## Tests

- `src/test/lib/capacitor-config.test.ts` — committed native config is production; the dev override accepts local addresses only.
- `src/clubhouse/__tests__/native.test.tsx` — Clubhouse sign-out tears down the push token first; the More sheet trips the swipe-back guard.

- `src/test/lib/native-capabilities.test.ts` — capability bridge contract.
- `src/test/lib/haptics-pref.test.ts` — preference gate.
- `src/test/lib/push-registration-pending-token.test.ts` — token parking.
- `src/components/fairway/overlays/keyboard-inset.test.ts` — every overlay
  edge that touches the bottom of the screen (`Sheet` bottom/left/right,
  `ModalShell`, the CoachHelm phone drawer) lifts by `--keyboard-height` and
  carries `data-fw-keyboard-aware`; the WebView never resizes for the keyboard
  (audit 2026-09-02: 27 sheets/modals carry text inputs).
