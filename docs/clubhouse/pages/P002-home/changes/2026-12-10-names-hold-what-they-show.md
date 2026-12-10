# P002 — Changelog

## 2026-12-10 — Latest rounds' faces and the phone's "not accepted" capsule say what they show

```text
Design package: none (Clubhouse presentation quality check, red since 3 Dec)
PR/commit:      agent/clubhouse-check-green
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `screens/home/CoachLatest.tsx`: each face in "Choose a round" is named by hidden text
  ("Sofia Alvarez, 70, Tuesday 1 December", unchanged) instead of an `aria-label`. axe's
  label-in-name rule (WCAG 2.5.3) counts the coin's initials as drawn text an `aria-label` must
  contain. VoiceOver reads the same name.
- `screens/home/CoachQueue.tsx`: the phone capsule's second line starts with a space, so
  "3 not accepted" and "2 events" are two words to assistive tech and sit inside the link's
  name. The leading space collapses on its own line: nothing drawn changes.

### Why

- The UI check's axe pass has failed on Home since merge train 2 (#2777, 3 Dec).

### Verification

- `screens/home/__tests__/latest-faces-and-queue.test.tsx`: names unchanged, and
  `expectLabelInName` on each face and on the phone capsule.
- axe 4.14 in Chromium and WebKit on the before and after markup (before: a violation; after: none).
- Screenshots: the quality workflow's phone (WebKit) and desk captures on the PR.
