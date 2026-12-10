# Stats (player) — Changelog

## 2026-12-10 — The course filter matches one course however it was typed

```text
Design package: one name, one place (PR3, 2026-12-10)
PR/commit: agent/one-name-one-place
Contract IDs: none
Actions: none
Data impact: reads `golf_courses.name` through the existing `course_id` link; no writes
Held items: none
```

### Changed

- The course filter matches on the shared course rule (`courseFilterKey`): a
  linked round reads under its library course's name, a typed-only round by its
  normalized name; the sheet lists each course once. Toughest holes keys courses
  through `roundCourseKey` (club-suffix folding kept). Season rounds embed the
  linked course's name (`season.ts`).
