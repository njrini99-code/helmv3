# Phone design: Send a suggestion (draft, no owner board)

Status: draft, 2026-12-01. Asked for by the owner on 2026-12-01: "a popup that
they can submit suggestions and it'll go to our email and detail who sent it".
No owner board draws it; this note is the spec until one does. Built from it in
the same change, on the pattern of Report a problem
([report-problem.md](report-problem.md)). Catalog: CH-1913 (the sheet), CH-1006
(didn't send).

## Where it opens

- **Phone:** the account sheet (the section strip's last pill), a row under
  Report a problem: "Send a suggestion". The account sheet shuts and the
  suggestion sheet opens in its place.
- **Desk:** the account menu at the sidebar's foot, under Report a problem; and
  the command palette (Cmd or Ctrl K), as an action found by "suggest", "idea",
  "feedback", "feature" and similar words.
- No floating button and nothing on any page: every page keeps its one primary
  action.

## The sheet

The shared `FormSheet` (`ui/FormSheet.tsx`): a bottom sheet on the phone (the
grab, drag to close, safe areas, `useSheetKeyboardFit` above the keyboard), a
centred card on the desk. Bar: Cancel, "Send a suggestion", Send.

- One field, "What would make Clubhouse better?", about five lines tall before
  it grows. Placeholder: "A screen you wish existed, a step that takes too long,
  something you’d change". At most 2000 characters; from 1800 a counter shows
  under it ("1850 / 2000").
- Under it: "It goes to the Helm team with your name and team, so they can
  follow up." Unlike Report a problem, this one does carry who sent it, because
  the owner asked for it, and it says so before Send.

## States

| State | What shows |
| --- | --- |
| Empty | Send is off. |
| Typing | Send is on. Cancel, a drag down, Esc or the backdrop ask first ("Discard your changes?", CH-8509). |
| Sending | Send reads "Sending…" and is off; the field is held; nothing closes the sheet. |
| Sent | The success haptic, the sheet closes, and a toast: "Thanks, the team will read it". |
| Didn't send (CH-1006) | The sheet stays, the words kept, the field marked invalid with "Your suggestion didn’t send. Your words are kept here, so you can try again." Send reads "Try again". Error haptic. |
| Five in an hour | The same, with "You’ve sent a few in the last hour. Try again later. Your words are kept here." |
| Offline | Nothing is sent: "You’re offline. Reconnect, then try again. Your words are kept here." Send reads "Try again". |

Reduce Motion: the sheet fades instead of rising (FormSheet's own rule); with
Animations off it swaps at once.

## What is sent

The browser sends the words and where the person was: the Bridge page
(`pageForPath`), the route key (`routeForPath`) and the platform as the signal
layer classifies it (`readSignalPlatform`). The server action
(`data/suggestion.ts`) checks each against a short pattern (anything off it
reads "Unknown") and reads everything about the sender itself, from the
session: never from the browser.

The owners get an email through the ops transport (`sendOpsAlert`,
`OPS_DIGEST_RESEND_API_KEY` to `OPS_DIGEST_TO`):

- Subject: `Suggestion from <Name> (<Coach|Player>, <Team>)` ("No team" when
  none can be read; `[preview] ` first outside production).
- Reply-To: the sender's account email, so the owner can just reply.
- Body (plain text and simple HTML, every value escaped): the suggestion, then
  From, Role, Team, Email, User id, Screen (page and route key), Platform,
  Release (`NEXT_PUBLIC_SENTRY_RELEASE`, or "Not set") and Sent (UTC).

Players may be minors. The owner asked for the sender's details in the email,
so they are there and nowhere else: nothing new goes to Sentry or PostHog, and
the server's log lines name a reason code and the role, never the words or an
email address. No table, no migration.
