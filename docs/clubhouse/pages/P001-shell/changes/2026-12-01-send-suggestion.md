# P001-shell — Changelog

## 2026-12-01 — Send a suggestion

```text
Design package: none (draft spec docs/clubhouse/phone/send-suggestion.md, no owner board)
PR/commit:      agent/send-suggestion
Contract IDs:   CH-1913, CH-1006 (catalog/shell.md)
Actions:        sendSuggestion (data/suggestion.ts, 'use server', withAdminObserved)
Data impact:    none (an email to the owners; nothing written to the database)
Held items:     none
```

### Changed

- The desk's account menu (sidebar foot) and the phone's account sheet list
  "Send a suggestion" under Report a problem; the command palette offers it as
  an action ("suggest", "idea", "feedback", "feature"). Each opens one shell
  sheet (`SendSuggestionHost`, mounted by `ClubhouseFrame`): one field, "What
  would make Clubhouse better?", a line saying it goes to the Helm team with
  your name and team, Send and Cancel. States: empty (Send off), sending, sent
  (closes, toast "Thanks, the team will read it"), didn't send, five in an hour
  or offline (CH-1006: words kept, Try again). A counter shows from 1800 of the
  2000 characters.
- The server action reads who sent it from the session (name, role, team,
  account email, user id), refuses a signed-out caller, trims and checks the
  text, holds five an hour per person, and emails the owners through the ops
  transport with Reply-To the sender.

### Why

- The owner asked on 2026-12-01 for "a popup that they can submit suggestions
  and it'll go to our email and detail who sent it".

### Verification

- `send-suggestion-sheet.test.tsx`, `data/__tests__/suggestion.test.ts`,
  `lib/__tests__/suggestion.test.ts`, `transport.test.ts`,
  `identity-menu.test.tsx`. Browser check: see the PR.
