# Changelog

## 2026-12-02 — Practice: Undo on a removed group (owner decision P1)

```text
Design package: owner decision P1 on PR #2718, 2 Dec 2026 (no confirm; an Undo instead)
PR/commit: agent/practice-merge-train
Contract IDs: CH-13583 (Bridge 131104)
Actions: none (builder state only; the autosave writes the result)
Data impact: none
Held items: none
```

### Added

- Removing a group in the builder shows "Group C removed" with Undo for the usual ten seconds. Undo puts the group back at
  its place with its name and players (`restoreGroup`), taking its players back from wherever they were moved meanwhile.
  A coach's own stations grid is not brought back; the stations follow the groups again.
