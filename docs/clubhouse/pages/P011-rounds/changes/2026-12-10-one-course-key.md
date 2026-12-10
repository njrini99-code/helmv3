# Rounds — Changelog

## 2026-12-10 — By course reads under the library course name

```text
Design package: one name, one place (PR3, 2026-12-10)
PR/commit: agent/one-name-one-place
Contract IDs: none
Actions: none
Data impact: reads `golf_courses.name` through the existing `course_id` link; no writes
Held items: none
```

### Changed

- The library's list read embeds the linked course's name
  (`course_library:golf_courses(name)`); a By course group reads under it when a
  round links one, else as typed (`course-key.ts` `courseDisplayName`;
  `roundCourseKey` is the one per-round key).
