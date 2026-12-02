# Changelog

## 2026-12-02 — Sign up: Back after a reload opens the question before, and waits on the account

```text
Design package: none (owner, 2 Dec: "Fix all issues", on the two Back findings from Codex's review of #2679)
PR/commit: fix/signup-back-after-finish, with the 29 Nov change
Contract IDs: none new
Actions: none
Data impact: none
Held items: none
```

### Changed

- After a reload part way through sign-up, Back opens the question before. A reload keeps the browser's entries but not
  the page that wrote them, so Back onto one loads the page again, and every such load opened on the draft's latest
  question: Back and the Back link reloaded onto the same question twice before anything moved. Each entry now records
  the questions it shows (`chAt`), and a page loaded onto it opens there, keeping every answer (`flow.ts` `onEntry`).
  Only a question on the draft's own way back is taken, never one behind the account.
- A sign-up that starts over on an entry from before a reload (a draft that could not be kept) numbers its entries past
  that one. Numbered from zero, its first Back read as Forward and did nothing.
- Back while the account is being made: already held on `main` since #2679 (the question's write holds the browser's
  Back as it holds the Back link). Now tested through the real screens, from the staff code to staff access.

### Why

- Owner, 2 Dec: "Fix all issues", on two Back findings from Codex's review of #2679: Back while a staff account is being
  made, and Back after a reload.

### Verification

- `screens/onboard/__tests__/history-back.test.tsx`: a reload on "When do you graduate?", then each Back loads the page
  on the entry behind and opens name, code, then the intro; after a reload and a Back the answers are kept and the next
  entry is numbered past it; a fresh start on an older entry steps back on its first Back; `onEntry` never opens a
  question behind the account. The three flow tests fail on the old code.
- `onboard.test.tsx`: the staff code, name and account, then the browser's Back while the account is being made: the
  question stays, the account is made once, and staff access opens. Fails with the write hold taken out.
