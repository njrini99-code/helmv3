# Phone design: Report a problem (draft, no owner board)

Status: draft, 2026-12-01. Asked for by the owner on 2026-12-01 to catch what
telemetry can't see: a wrong number, a confusing screen, a tap that "didn't
work". No owner board draws it; this note is the spec until one does. Built
from it in the same change. Catalog: CH-1912 (the sheet), CH-1005 (didn't send).

## Where it opens

- **Phone:** the account sheet (the section strip's last pill), a row under
  Help: "Report a problem". The account sheet shuts and the report sheet opens
  in its place.
- **Desk:** the account menu at the sidebar's foot, under Help; and the command
  palette (Cmd or Ctrl K), as an action found by "report", "bug", "wrong",
  "broken" and similar words.
- No floating button and nothing on any page: every page keeps its one primary
  action.

## The sheet

The shared `FormSheet` (`ui/FormSheet.tsx`): a bottom sheet on the phone (the
grab, drag to close, safe areas, `useSheetKeyboardFit` above the keyboard), a
centred card on the desk. Bar: Cancel, "Report a problem", Send.

- One field, "What went wrong?", about five lines tall before it grows with
  what is typed (touch) or by its grip (desk). Placeholder: "A number that
  looks wrong, a button that did nothing, a screen that was confusing". At most
  2000 characters.
- Under it: "Sent with the screen you’re on and your last few steps. Never your
  name or email."

## States

| State | What shows |
| --- | --- |
| Empty | Send is off. |
| Typing | Send is on. Cancel, a drag down, Esc or the backdrop ask first ("Discard your changes?", CH-8509). |
| Sending | Send reads "Sending…" and is off; the field is held; nothing closes the sheet. At most 12 seconds. |
| Sent | The success haptic, the sheet closes, and a toast: "Report sent" + "Thank you. It helps us fix what went wrong." |
| Didn't send (CH-1005) | The sheet stays, the words kept, the field marked invalid with "Your report didn’t send. Your words are kept here, so you can try again." Send reads "Try again". Error haptic. |
| Offline | Nothing is sent: "You’re offline. Reconnect, then try again. Your words are kept here." Send reads "Try again". |

Reduce Motion: the sheet fades instead of rising (FormSheet's own rule); with
Animations off it swaps at once.

## What is sent

Sentry user feedback (`captureFeedback`, the session replay linked when one is
recording), so the Bridge's Sentry views (`ui:[clubhouse,bridge]`) list it:

- the words, every email address masked as the app's other Sentry events are
  (`maskEmails`), then cut to 2000 characters;
- tags: `ui: clubhouse`, the role, the Bridge page (`pageForPath`), the route
  key (`routeForPath`) and `surface: shell.report`;
- context `clubhouse_trail`: the last 12 steps of the failure trail
  (`readSignalTrail`), each masked and cut to 120 characters;
- the page's path, without its query or fragment.

Players may be minors: no name, no email, no contact field. Of the scope's user
only the opaque id the app already sets on every Sentry event is kept.

Feedback events skip the app's `beforeSend` (Sentry calls it for error events
only), so the masking, the query strip and the tags are applied on a scope of
the send's own (`scrubReportEvent`). They also skip its production-only gate:
a report from a preview or a local build reaches Sentry tagged with that
environment (open question for the owner).

The same report is also emailed to the owners, side by side with the Sentry
send (2026-12-03, Sentry's free quota had run out and was keeping nothing):
`emailProblemReport` (data/report-problem.ts) through the ops transport to
`OPS_DIGEST_TO`, as Send a suggestion is. Subject "Problem report (Coach)" or
"(Player)" then the first words; the body has the words and the last steps,
masked the same way, then the role and opaque user id read from the session,
the screen, platform, release and time. No name, no email, no Reply-To,
keeping the sheet's promise. Ten an hour per person. The first send to land
counts as sent and closes the sheet without waiting on the other, so a slow
email never holds it after Sentry has answered. Neither landing within 12
seconds is a failure (CH-1005); a send still under way keeps going. Neither
stops the other, so a failed email never loses the Sentry report.
