# Changelog

## 2026-11-29 — The phone footer's gap is a spacing step

```text
Design package: none (owner, 29 Nov: "Fix them and merge", the two tests the front door audit left red on main)
PR/commit: types/auto-regen (#2677)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- Phone: "Create an account" and Privacy · Terms sit 32px apart (`--ch-space-8`) instead of 30px, so the gap is on the
  spacing scale. Their 44px hit areas still clear each other, now with two more pixels to spare.
