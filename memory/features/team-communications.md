# Feature: Team Communications

## Status

- active

## Current State

Read receipts are scoped to the active conversation and viewer. Switching
threads immediately clears the previous group’s marks and direct-read time;
only the target thread’s cached receipts may render while its read is pending.
Events and reads from a previous thread cannot update the current receipts.

Team Communications covers realtime team messaging and coach-to-team announcements. Messaging is conversational and realtime; announcements are structured broadcasts with urgency, targeting, linked documents, inline tasks, and acknowledgement tracking.

When a player or coach opens a conversation, the thread starts at the newest
loaded message. Later realtime messages preserve a reader's position unless
they are already near the bottom; an explicit search result takes precedence
and opens at its matched message instead. The search target consumes the
initial-open sentinel so it cannot be overwritten by a stale initial scroll.

The immersive mobile thread uses one bottom safe-area inset, owned by the
composer. Its writing field sits in a compact flush footer. Attachments open
in the shared scrollable Sheet on phones and a menu on desktop. Group details
use Sheet.Body so long member lists scroll within the viewport. Group creation
dates use the conversation row's UTC calendar date because conversations carry
no team-timezone field; the same group metadata therefore renders identically
on every client.

The mobile inbox has one Messages header with working All, Unread and Groups
filters. Short conversations settle near the composer; longer histories retain
the existing scroll anchoring.

On a phone the coach's conversation list keeps the Team hub tab row
(Messages · Announcements · Tasks · Documents) under the shared top bar, as
the other three tabs do; the list's height subtracts it through
`--fw-hub-subnav-offset` (0px for players, who have no tab row). An open
thread drops the row with the rest of the shell chrome (`data-fw-immersive`),
and from `md` the route-scoped rule keeps hiding it beside the two-pane
workspace's own header.

On desktop and tablet the inbox fills the app content window beside the left
navigation, with a compact fixed-width rail and an uncapped thread panel.
Route-scoped `data-fw-messages` CSS removes the duplicate shell header and its
bottom reservation. Individual bubbles retain readable widths. The shared
`globals.css` file is outside the feature router; only this route-scoped rule
is part of the messaging change.

Header, rail, and composer derive conversation kind from participant count
(and ids when count is absent). A two-person broadcast resolves its actual
counterpart even when its storage group flag is set. Real groups retain their
full title; unresolved identities use an honest generic label.

Incoming avatars anchor to the final bubble in a sender group, independent of
reaction and timestamp height. Reaction controls retain 44px hit areas around
compact 28px visual badges that meet the bubble edge. Switching conversations
closes action/group overlays and rejects previous-thread action targets.

Message reactions are persisted in golf_message_reactions using the session
client and existing participant RLS. Hold a message (or right-click on desktop)
to add one; desktop also exposes a keyboard-focusable action button. Desktop
and touch use an anchored, collision-aware popup beside the held message.
Touch bubbles suppress native text selection and WebKit callouts; mouse text
selection remains available and Copy is an explicit action. A drag cancels the
hold timer so scrolling does not accidentally open reactions. The warm glass
reaction rail and actions sit over a softly blurred backdrop, with a crisp
selected-message preview and an entrance/exit from the message anchor. Bounds
respect the actual device insets; reduced motion removes the lift transition.
Both show active reactions and pending state. Reaction hover/count
feedback and composer send transitions respect reduced motion. Tap a reaction count to add/remove your own reaction. Counts include
distinct members, refresh through realtime, and reload on window focus. Errors
remain visible; switching threads discards stale fetch results. Removing a
reaction targets the current user's row only and never edits group membership.
Every reactions read and write is gated on `client.auth.getSession()` first
and the hook re-loads on `SIGNED_IN`/`TOKEN_REFRESHED`: the browser client is a
singleton, but the session it carries can be absent at the moment a call fires
(reliably so on iOS WKWebView after backgrounding), and `golf_message_reactions`
deliberately grants `anon` nothing, so an ungated call fails with `42501`
rather than RLS's silent empty set. That is the table doing its job — never
widen the grant; gate the call (measured 2026-09-09T18:31:49Z, one ungated GET
went out with no JWT in the same millisecond an authenticated heartbeat left
the same device). Likewise `getPlayerNotificationCounts` returns
`{ success: true, authExpired: true }` for a dead session, mirroring the coach
action, so the 45s badge poll stops instead of persisting "Not authenticated"
to the Bridge every tick.
`20260908160000_golf_message_reactions_access.sql` reconciles the already-live
membership helper, reaction policies, indexes and publication into migration
replay. The declarative schema already carried those objects; the earlier
reconstructed table migration omitted them. `golf_message_reactions.sql`
exercises authenticated member/outsider behavior with rolled-back fixtures.
The phone composer keyboard contract is measured in
`e2e/golf-critical-paths.spec.ts`, rather than counting a particular CSS formula.

These surfaces are operationally important because they touch files, notifications, task creation, player acknowledgement, and team access rules.

Clubhouse Messages (`src/clubhouse/screens/messages/`) follows the owner's
Apple Messages interaction reference while retaining the existing GolfHelm
palette. Phone Return inserts a line; tapping Send sends. Grouped bubbles retain
sender-run geometry, direct conversations use the available thread width, and
long-press actions keep the selected message's context.

Quoted replies use the existing nullable `golf_messages.reply_to_id` foreign
key. Sending validates that the target belongs to the same conversation after
participant authorization; replay equivalence includes the reply reference.
Optimistic and failed/retried messages retain it. Unresolved parent content
remains unavailable rather than being invented. This adds no schema or policy
change and does not establish live-account persistence before deployment.

Attachment sends distinguish complete, partial, refused and unconfirmed
outcomes. Stable message and attachment UUIDs use the existing primary keys;
replay must prove the sender, conversation, text, reply target and metadata
match. An unconfirmed write never triggers destructive storage cleanup.
A known metadata refusal with delivered text keeps only unsaved files in the
composer; Retry does not resend that delivered text. An unconfirmed send
retains its original payload and identity, including across a page reload,
until a matching replay confirms its outcome. Pending send metadata is scoped
to the authenticated viewer and conversation, without credentials or file bytes.
Each replay rechecks the active session, and the server verifies the expected
sender before writing. Stale hook instances cannot overwrite a newer request
marker; logout epochs prevent late responses from confirming a new session.
A refusal after an earlier unconfirmed request does not prove that write absent
and therefore retains its pending identity and uploaded files. Parallel uploads
settle before a known pre-write failure cleans their orphaned objects.

The thread follows composer, quote, image and keyboard size changes only when
the reader was already at the newest messages. Someone reading older content
keeps that position. The phone editor fits six 20px lines, including padding
and borders, before longer drafts scroll within the field. Desktop retains its
132px cap. This is verified with local fixtures and disposable
loopback data, not a claim about physical-device frame timing.

## Primary Entry Points

### Routes

- `src/app/golf/(dashboard)/dashboard/messages/**`
- `src/app/golf/(dashboard)/dashboard/announcements/**`

### Components

- `src/components/golf/messages/**`
- `src/components/fairway/pages/messages/**`
- `src/components/golf/announcements/**`

### Actions

- `src/app/golf/actions/messages.ts`
- `src/app/golf/actions/message-attachments.ts`
- `src/app/golf/actions/conversation-hide.ts`: Clubhouse's "Delete
  conversation", a per-person hide stamped on the caller's own
  `golf_conversation_participants.hidden_at`. The column comes with the HELD
  migration `20261008160000_golf_conversation_hidden_at.sql`; until it is
  applied, `canHideGolfConversations` is false and Messages offers no Delete.
  That probe reads the column, so while it is missing each server instance
  remembers the 42703 answer for five minutes and answers false without a read
  (2026-10-16, Q8); after the apply, the column is found on the first probe past
  the expiry. Only the missing-column answer is kept. Tests:
  `src/app/golf/actions/__tests__/hide-golf-conversation.test.ts`.
- `src/app/golf/actions/announcements.ts`
- `src/app/golf/actions/communication.ts`

## Core Data

- `golf_conversations`
- `golf_conversation_participants`
- `golf_messages`
- `golf_message_attachments`
- `golf_announcements`
- `golf_announcement_acknowledgements`
- `golf_announcement_documents`
- `golf_announcement_recipients`
- `golf_announcement_tasks`
- Inline task records in `golf_tasks` and `golf_task_assignments`.

## Data Flow

```txt
Message send
  -> optional client-side attachment upload to Supabase Storage
  -> sendGolfMessageWithAttachments()
  -> INSERT golf_messages            (commits FIRST, has_attachments: true)
  -> INSERT golf_message_attachments (separate statement, may fail alone)
       on failure (2026-09-07, G-08): remove the orphaned storage objects,
       then either delete the message (no text survived -> success: false, the
       composer keeps the draft) or clear has_attachments and CONTINUE to the
       timestamp update and fan-out, returning attachmentsFailed: true
  -> update participant last_read_at
  -> Supabase Realtime pushes to participants

Announcement create
  -> optional direct file upload from the composer (uploadGolfDocument ->
     createGolfDocument: file lands in the team document library, then the
     new document id joins documentIds)
  -> createEnrichedAnnouncement()
  -> READ golf_announcements: the same coach, team, title and body in the last
     2 minutes returns that post's id and stops (a retry after a lost response);
     a failed read goes on to the insert
  -> INSERT golf_announcements
  -> INSERT targeted recipients or broadcast metadata
  -> INSERT linked documents
  -> optionally create inline tasks and task assignments
```

## Warm start: the rail and the open thread paint from cache (2026-09-10, hardened 2026-09-22)

"It loads separately each tab I click." Every visit to Messages re-ran the
whole conversation waterfall from a blank skeleton because the data lived in
React state, which dies with the component.

- `useGolfConversations(viewerUserId, activeTeamId)` / `useGolfMessages(conversationId,
  viewerUserId)` accept the signed-in user's id (FairwayMessages passes it
  from `useGolfUser()`), so neither hook waits on `auth.getUser()` before its
  first query. Both still resolve the id themselves when a caller omits it.
- Both hooks read `src/lib/golf/client-resource-cache.ts` on mount — a
  module-level Map mirrored into sessionStorage. Keys are scoped by VIEWER,
  not just by conversation/user:
  - `messagesCacheKey(conversationId, viewerUserId)` — `MessageWithReadStatus.isRead`
    is computed relative to "the participant who is not me"
    (`fetchOtherParticipantReadStatus`), so an unscoped key would let one
    participant's read-receipt view leak into another's paint of the same
    shared `conversationId` on a shared device.
  - `conversationsCacheKey(userId, activeTeamId)` — `loadGolfConversationRail`
    narrows a multi-team head coach's rail to `getGolfActiveTeamConversationIds()`
    (the `golf_active_team` cookie); an unscoped key kept painting the team
    a coach had just switched AWAY from, because `TeamSwitcher`'s
    `router.refresh()` re-renders Server Components but does not reset this
    client cache or remount the hook.
  A warm key paints immediately with `loading: false`; the fetch then runs
  and swaps rows in silently. `loading` is true ONLY when there is nothing to
  show. Optimistic rows whose send failed are never written to the cache.
- `loadGolfConversationRail(supabase, userId)` is the rail waterfall as a
  plain function. `useGolfSurfacePrewarm(userId, teamId)` (mounted in
  Fairway's dashboard shell until Fairway retired on 2026-11-14; nothing mounts
  it now) runs it once per (viewer, active team) on idle and
  `router.prefetch`es Calendar always and Messages only WITH a team —
  `FairwayMessages` hard-blocks a teamless viewer with an empty state
  ("No team found"), so there is nothing to usefully warm, and warming it
  anyway risks caching the wrong team's rail ahead of resolution. Loaded via
  a dynamic `import()` of `use-golf-messages.ts` so the shell's own bundle
  (every dashboard page) doesn't carry the whole messaging module.
- Sign-out calls `clearAllCachedResources()` on BOTH paths that end a golf
  session: Clubhouse's sign-out (`src/clubhouse/lib/sign-out.ts`) and the
  idle-timeout logout (`src/lib/auth/session-activity.ts`) — the latter was missed in the
  original cut and is exactly the shared-device case (a team iPad left
  signed in) this cache exists to guard. `clearAllCachedResources()` also
  bumps a module epoch (`getCacheEpoch()`); every write that follows an
  `await` (a fetch already in flight when sign-out fires) captures the epoch
  BEFORE the fetch and is dropped via `writeCachedResourceIfCurrent` if a
  clear happened in between, so a slow response cannot resurrect a
  signed-out viewer's data.
- Raising `experimental.staleTimes.dynamic` in next.config to extend this to
  the client Router Cache (RSC payload reuse across tab navigation) was tried
  and DROPPED — see calendar-events.md. It is process-wide (Baseball/Lift
  Lab/Admin too), and the Router Cache can serve a page from memory on a
  client-side back/forward navigation without re-checking auth; no sign-out
  path here busts it yet. The warm start above does not depend on it —
  `next.config.mjs` carries no diff for it.

## Business Rules

- A team broadcast reaches the whole team only with `allPlayers: true`; an empty
  or missing player list is refused with nothing written, and only active
  members are added (2026-10-17). Fairway Messages opens every `?conversation=`
  and `?player=` link, not only the first. Regenerating a
  join code fails visibly when the code was not saved.
- Participants should only read conversations they belong to.
- Message attachments must be scoped to the conversation/team and should not expose storage paths broadly.
- Announcement targeting must be explicit: broadcast or recipient-specific.
- Required acknowledgements need durable tracking per player.
- Inline announcement tasks must stay consistent with task assignment state.
- Urgent announcements may need push/email/in-app notification treatment; check current notification wiring before claiming it exists.
- Notification center (2026-09-28, audit row 56): calendar rows older than 30 days (`CALENDAR_UNREAD_MAX_AGE_DAYS`) stop counting as unread in the feed and in the coach/player badges, and collapse into one read "N older calendar updates" item on the first page. The first page reserves min(5, limit/3) slots for CoachHelm receipts. Nothing is deleted or marked read in the database.
- A text send retries ONCE, after 750 ms, when the server-action POST fails
  at the transport layer (WebKit "Load failed", Chromium "Failed to fetch" —
  `withOneTransportRetry` in `src/lib/transient-network-error.ts`). Any other
  failure, and a second transport failure, still surface the toast and keep
  the draft. Field evidence 2026-09-01/02: two Shenandoah phones lost a send
  this way with `navigator.onLine === true`, and Vercel logged no
  `message_sent` for either — the request never arrived. A retry carries the
  same duplicate risk as the player's own re-tap and nothing more; a
  schema-backed idempotency key is the answer if duplicates ever become costly.

## UI Contract

- Messaging needs realtime update behavior, attachment preview, read state, and empty conversation states.
- Opening a conversation must land at its newest message without forcing a
  reader back to the bottom after they scroll upward.
- Announcement coach view needs creation, targeting, urgency, documents, tasks, and acknowledgement tracking.
- The composer's Attachments section renders for any coach with a team (2026-08-26): it offers direct device upload (25 MB cap, mirrors the Documents-page accept list) plus the library picker; it must NOT be hidden just because the team library is empty.
- Announcement player view needs compact cards, clear acknowledgement action, linked documents/tasks, and urgency state.
- Mobile versions should keep primary action clear and move lower-priority controls into sheets or menus.
- On a phone the immersive messages column fills the viewport minus
  `--keyboard-height`, with its sole bottom safe-area inset in the composer, which sits
  directly above the keys ("I can't see what I'm typing", Shenandoah team
  chat 2026-09-01); the thread pane re-pins to the newest message when its
  region shrinks, and the composer drops its home-indicator pad while the
  keyboard covers the home indicator. The screen carries
  `data-fw-keyboard-aware` so the shell's global scroll-into-view stays out.
- On a phone with a thread open, the inbox masthead (`ViewHeader`) is hidden
  (`hidden md:block`) so the thread gets the screen; the thread header carries
  Back. With both stacked, 100–272px of an 844px viewport was left for the
  conversation and read as "doesn't load the newest message" (mobile audit
  2026-09-02, UI-4).
- **Coach announcement edit (2026-09-02, GAPS_AUDIT_INTERACTION_CRUD).**
  Before this, there was no Edit action anywhere — expanding a posted
  announcement only revealed Delete, so fixing a typo meant a destructive
  delete-then-recreate that also discarded every acknowledgement. The coach
  card (`FairwayCoachAnnouncementCard`) now shows an Edit control (ghost
  variant, matching Delete's size) next to Delete once expanded. Edit opens
  the same Sheet component the create flow uses
  (`AnnouncementFormSheet`, mode-aware, in `FairwayCreateAnnouncement.tsx`)
  prefilled from the announcement's own title/body/urgency/
  requires_acknowledgement, and calls the new `updateAnnouncement` server
  action (announcements.ts), authorized identically to `deleteAnnouncement`
  (any coach staffed on the announcement's team, F036/F037 — not just the
  original author). **Editable: title, body, urgency,
  requires_acknowledgement — the row's own columns.** Recipients
  (`golf_announcement_recipients`), attachments
  (`golf_announcement_documents`), and inline tasks (`golf_announcement_tasks`
  / `golf_tasks` / `golf_task_assignments`) are deliberately NOT editable —
  changing any of them means delete-then-reinsert of junction rows, the exact
  DELETE-then-INSERT-in-a-save-path shape the Review Gate blocks, and
  re-targeting recipients would silently orphan existing
  acknowledgements/task-completions. Delete-and-recreate remains the path for
  changing those. Toggling `requires_acknowledgement` is non-retroactive in
  both directions: turning it off does not clear already-acknowledged
  players' acknowledged status, and turning it on does not require anyone who
  already read the original version to (re-)acknowledge — existing
  `golf_announcement_acknowledgements` rows are never touched by the edit
  action. The card patches its own collapsed header optimistically on save
  (an `override` local state cleared once the prop's own fields catch up via
  `router.refresh()`) rather than waiting on a full reload.

## Conversation Rail Failure Semantics (2026-08-27)

The rail distinguishes "backend failed" from "genuinely empty" — a failed load
must never render the cheerful "No conversations yet" (P257).

`useGolfConversations` reads from TWO sources: the
`get_golf_conversations_with_details` RPC (primary) and a direct
`golf_conversation_participants` query for team chats (supplement, "in case DB
function doesn't include them"). The terminal decision is
`(rpcError ?? groupConvsError) && !conversationsData?.length` →
`setError(true)`; `MessageConversationRail` then renders explain + Retry.

Deliberately NOT an early return at the team-chat query: it supplements the RPC,
so returning on its failure would blank a rail whose DMs loaded fine. The rail
keeps rows on screen when `error && conversations.length > 0`. Before
2026-08-27 that query's failure was logged and then fell through, so a user
whose team-chat read was denied saw an empty inbox with no error — the exact
masquerade P257 exists to stop.

## Attachment send is two statements, and that shapes two behaviours

`golf_messages` and `golf_message_attachments` are inserted separately, so a
message can exist for a window — or permanently — without its attachment rows.
Two different readers handle the two cases, and confusing them is easy:

- **Transient (the commit race).** A recipient's fetch lands between the two
  commits and legitimately reads zero attachment rows with no error.
  `MessageThreadPane`'s SUCCESSFUL-BUT-EMPTY branch treats this as unresolved
  and offers a retry, which usually closes the race. Correct, and deliberate.
- **Permanent (the insert failed).** Since 2026-09-07 the action no longer
  leaves this state reachable: it compensates and clears `has_attachments`, so
  a flagged-but-empty row now means only the race above. Before that fix the
  two were indistinguishable to the reader, the retry could never succeed, and
  the sender had been told the send worked (G-08).

Consequence for future work: **do not "simplify" the compensation into an early
return.** A message whose text survived really was delivered, so it must still
reach the fan-out; a test pins this.

## Two team flags on `golf_conversations`, and which one the UI means

`is_team_chat` and `is_team_channel` are DIFFERENT flags, not two spellings of
one. `get_golf_conversations_with_details` returns its `is_group` column as
literally `COALESCE(c.is_team_chat, FALSE)` — so `is_team_chat` is the grouping
flag the messages UI consumes, under another name. `is_team_channel` is
separate and is used inside that function only by its own `ORDER BY`; nothing
in the messages UI branches on it. `golf_conversations_select_v2` grants on the
union of the two, and `idx_golf_conversations_team_channel` indexes only
`is_team_channel = true`. Full evidence and the production distribution:
`docs/archive/messages-v2-audit-2026-09/M01-TEAM-FLAGS.md`.

Two consequences worth carrying:

- **Inbox ordering is the client's, not the RPC's.** The function orders
  channel-first then `updated_at`; the hook re-sorts by
  `last_message.created_at`, and the rail buckets by time before rendering.
  That is deliberate — do not "restore" the RPC's pin at the hook level.
- **`is_group` still cannot answer "is this a group?"** A broadcast to one
  player carries `is_team_chat`, so `conversation-kind.ts` derives from
  `participant_count` instead. `is_team_channel` would be worse there, not
  better: it is true for a small minority of real team chats.

### Held, not applied: one channel per team, kept in step with the roster (2026-11-10)

Owner decisions of 2026-11-10, written as held migrations (`supabase/migrations/HELD.md` has a row each; none is on
production). Until they are applied the paragraph above is the whole truth: only the service-role seed script creates
a channel, and nothing adds or removes a member when the roster changes.

- `20261110090200` + `20261110090300`: a team has at most one channel (unique index on `team_id WHERE
  is_team_channel`). The ensure function that `20261110090300` adds in `helm_private` creates it the first time a player becomes active
  or a coach is staffed, owned by the primary coach (else the coach staffed first), titled `<team name> — Team
  Channel`, and fills it from the roster. A team with no coach has no channel.
- `20261110090400`: a person whose last role on a team ends (roster row no longer `active` or deleted, staff row
  deleted) loses their participant rows in that team's channel and team chats. One-to-one threads stay. Rejoining puts
  a player back in the channel only.
- `20261110090500`: the same for the teams and people that exist today, once (a data change the owner approves on
  its own).
- `20261110090600`: only someone on the team can add a member to its channel or a team chat, so a creator who left
  cannot put themself back.

Two things the UI will show once channels exist everywhere, both from the count rule above: Fairway draws a channel
with one or two members as a direct thread (the other person's name, or "Conversation member" for a coach alone),
and an empty channel's row reads "No messages yet" in the EARLIER section. Making `isGroupConversation` return true
for `is_team_channel` fixes the first; a channel is always a group, unlike `is_team_chat`.

### Clubhouse follow-ups to the same race (2026-10-31 audit)

- The Clubhouse attachment tile (`Attachments` in `MessagesView.tsx`) asks once
  more after 1.5 s when a message flagged `has_attachments` first reads zero
  rows, and re-signs the files (1 h URLs) when the tab becomes visible after 45
  minutes, keeping the old tiles on screen if that read fails.
- `applyRealtimeMessageUpdate` follows `has_attachments`, so an open thread
  draws
  the files when the sender flags the row, and drops the chip when the sender
  downgrades it after a failed upload.
- `getGolfMessageAttachments` returns no files for a deleted message.
- `searchGolfMessages` leaves out conversations the viewer deleted (until a
  message arrives after the hide, the inbox's own rule) and names a DM after the
  other person even when only the viewer's own messages matched.
- The rail refetches (300 ms debounce) on any `golf_conversations` UPDATE the
  client receives, so a deleted conversation returns when the other person
  writes.

## The conversation rail is one list on one cadence (2026-09-07)

The rail's rows are a divided list, not a stack of cards, and the rule is
load-bearing rather than cosmetic: **every row occupies an identical box**.
Same padding, no radius, no per-row shadow, no inter-row gap — rows are
separated by a `divide-y divide-border-subtle` hairline, which costs no
vertical space. Unread is carried by a `bg-surface` tint plus the heavier name
weight and the count badge — `surface` and not an accent tint, because the row
already spends accent on the Badge, the group glyph and the timestamp, and
tinting the row accent as well makes the badge and glyph disappear into their
own background. Desktop selection is a leading accent rule
painted as an inset shadow.

Why it is written down rather than left to taste: giving unread its own
elevated card makes the list's PERCEIVED rhythm depend on which rows happen to
be unread. Measured at 390x844 with six conversations, the box gap was a
uniform 6px but the eye read 6px between two carded rows (it lands on the card
edges) and 30px between two flat rows (no edge, so it measures text-to-text
across 12 + 6 + 12), with an 80px row against a 72px one on top of that. The
approved artboard specifies the card and cannot show this, because it never
stacks two flat rows; `DECISIONS.md` G-50b — take the rule, not the specimens
— is the authority for shipping the rule instead. The same treatment is
`FairwayQualifierLeaderboard`'s, and the rail's docstring forbids the
alternative ("never a card-in-card").

Anything that reintroduces a per-row box — a radius, a shadow, a gap, a
taller unread row — brings the uneven cadence back.

**Depth belongs to the list, not the row.** Each triage section is a raised
card (`rounded-card bg-surface shadow-raise`); the rows inside it are flat and
identical. That is what lets the surface read as lifted without the rhythm
depending on which rows are unread. The unread fill is `bg-elevated` — one step
above the card it sits in.

**One radius token, one shadow token — and the ramp already decided which.**
This shipped once as `rounded-fw-lg` carrying `--fw-shadow-card` composed over
`--fw-shadow-soft`, and was rejected as "doing too much". Both halves are
over-reach a token comment names outright, so the rule generalises past this
surface: `--fw-radius-lg` (28px) is reserved for "modals, sheets, hero plinths,
glass bars" and `--fw-radius-card` (20px) says "THE card radius", so a list card
taking the sheet radius is a token misuse rather than a taste call; and **every
tier in the shadow ramp already contains its own contact layer**, so composing
two tiers doubles it — `card` + `soft` reads ~0.11 at 2px blur, a hard dark edge
at the card's foot. A contact shadow is the "resting on" tell, which is the
opposite of floating. If a surface should float, take the tier whose comment
says so (`--fw-shadow-raise` — "popovers / floating glass"), and take it as the
mapped `shadow-raise` utility rather than a `[box-shadow:…]` bracket.

**Bubble fills are roles, and the roles are not interchangeable.** The incoming
bubble is `bg-elevated`, not `bg-surface-sunken`. Sunken is the WELL role (input
tracks, insets — surfaces that sit down into the page) and shipping it here made
the thread read flat no matter what shadow sat underneath, because the fill was
fighting the shadow. The artboard paints incoming as the brightest cream in the
system. The own bubble is `--fw-shadow-raise`, a neutral interim: the artboard's
own-bubble ambient is HUED and no shadow token is, which is open as A03 #8.

## The conversation rail's last message is a preview, not a message

`last_message` on `GolfConversationWithMeta` is typed
`GolfConversationLastMessage` — `content`, `created_at`, `sender_id`, and
nothing else, because those are the only three scalars the RPC returns about
the newest message. It deliberately has no `id` and no `read`: it used to be
typed as a full `GolfMessageRow`, which forced the transform to invent them
(`id: ''` on every row in the inbox, `read: false` always — G-15).

Keep it narrow. The type IS the enforcement: widening it back to a row type is
what would let a consumer key on a fabricated id again, and `npm run typecheck`
is the check that catches it.

## Group membership: two facts, one query, and a role that does not exist

A group conversation's member list and its "N members" count come off the SAME
`golf_conversation_participants` rows, deliberately — they used to be two
independent facts (a count from the participant query, a hardcoded `[]` for the
ids) and could disagree. That query is paginated (`fetchAllRowsResult`, ordered
on `id`): it supplies identity now, not just a cardinality, so the PostgREST
1000-row cap would drop MEMBERS rather than merely under-count.

`creator_id` and `participant_ids` reach the UI on both origin paths. The RPC
selects `c.created_by AS creator_id` itself; the supplemental team-chat path
sets it from `conv.created_by`. What used to lose them was the transform's
`is_group` branch, which did not copy them onto `GolfConversationWithMeta`.

**There is no participant role column.** `golf_conversation_participants` has
`conversation_id, id, joined_at, last_read_at, muted_until, notification_level,
user_id` and nothing else. The Admin badge on a member row is
`golf_conversations.created_by` — a true fact about the row, read-only by
construction, with no schema to write a promotion to. `users.role = 'admin'` is
a PLATFORM super-admin flag and must never be used here: it would badge a Helm
staff account as a group admin and the actual creator as nothing.

A member row's subtitle is role-dependent — `golf_coaches.title` for a coach,
`Class of {golf_players.graduation_year}` for a player — and renders **nothing**
when the column is empty. That is why `GroupMember` is its own type rather than
`GolfConversationParticipant`, whose `subtitle` is required and whose DM path
fills the gap with `'Golf Coach'` / `'Golf Player'`.

<!-- schema-drift-absent: golf_group_membership_management, golf_active_team -->
<!--
  `golf_user_on_conversation_team` used to be declared here while
  20260907160000 was unapplied. It is applied (verified live 2026-09-29, see
  "Group membership management" below) and it is in `src/lib/types/database.ts`,
  so it is a real object again and is no longer exempt from the drift check.
  `golf_group_membership_management` is not a database object at all — it is
  the pgTAP suite's own filename, which happens to start with `golf_`:
  `supabase/tests/rls/golf_group_membership_management.sql`.
  `golf_active_team` is not a database object either — it is the cookie name
  `getGolfActiveTeamConversationIds()` reads to scope a multi-team head
  coach's conversation rail (see the warm-start cache-key section below).
-->

## Group membership management, and why it needed a policy change

Adding or removing a member of a team chat is NOT a wiring problem. Verified
against live production `pg_policies` before any code was written:

- `golf_participants_delete` was `USING (user_id = auth.uid())` — self only. A
  creator could not remove anybody.
- `golf_participants_insert_v2`'s creator branch carried
  `AND NOT golf_conversation_has_other_participant(conversation_id)`, so an
  insert into a thread that already held someone else was refused.

That clause is
`20260819070000_conversation_creator_cannot_inject_third_party.sql`, added
after a **verified production attack**. So "Leave group" was the only membership
mutation the product could perform until
`20260907160000_golf_team_chat_membership_management.sql` was applied.

**It is applied.** A read-only check of production on 2026-09-29 (metadata only,
no rows) found: version `20260907160000` recorded in
`supabase_migrations.schema_migrations`; `public.golf_user_on_conversation_team`
present in `pg_proc`; the `golf_conversation_participants` INSERT policy's
`with_check` calling it; and a DELETE policy branch bounded on `is_team_chat`
and `created_by`. `src/lib/types/database.ts` carries the function too. Adding
members (`addGolfGroupMember`, `getGolfGroupAddCandidates`) therefore works in
production, and the Clubhouse view uses it (D-45, D-47; see "Clubhouse view").

**The new migration is a scoped allowance, not a reversal.** The 2026-08-19
branch authorized an insert on the sole basis that the actor created the
conversation — no bound on which conversation, none on who was being added, and
reachable against a private DM. The replacement is bounded on three axes at
once, and all three must hold:

1. the conversation is a genuine team chat (`is_team_chat AND team_id IS NOT
   NULL`) — a DM is unreachable, which is the case the attack used;
2. the actor is the conversation's `created_by`;
3. **for INSERT**, the person being added is already an active player or a
   coach on the owning team (`golf_user_on_conversation_team`, a target-user
   helper — `golf_conversation_on_my_team` answers for the CALLER and cannot
   be aimed at someone else).

The DELETE branch adds `user_id <> auth.uid()`, which given branch 2's creator
requirement is exactly "not the creator's own row" — so Remove is never a
second, unlabelled way to leave. Removing yourself is still the self-delete
branch, i.e. Leave.

**The DELETE branch does not rest on the 11-of-11 observation, because this
change staled it.** 20260819070000's header recorded that no golf conversation
had a creator who was not a participant, and the DELETE branch would have been
free to lean on that — except the same change ships Leave group, which the
creator can use. Re-asked directly against a real Postgres: acting as a creator
who is NOT a participant, the conversation IS visible (a coach branch in
`golf_conversations_select_v2`) but ZERO participant rows are, because
`golf_participants_select_v2` has no coach branch. A DELETE over invisible rows
removes nothing, so a departed creator was already powerless. The branch states
the bound itself anyway — `conversation_id IN (SELECT user_conversation_ids(…))`
— deliberately redundant, so that a DELETE branch's only real bound never lives
in a different policy one edit away from disappearing unnoticed.

A group CAN end up with no creator among its members, via Leave. The
consequence is that nobody can remove anyone afterwards, which is the intended
direction to fail in.

**Adding a member hands them the whole backlog.** `golf_participants_select_v2`
grants a participant the conversation's full prior history and this migration
does not change that. There is no per-message join watermark in the schema, so
"only messages after you joined" is a different feature, not a variant.

**Creator-only, not any coach on the team.** `golf_conversation_participants`
has no role column of any kind, so `created_by` is the only thing "admin" can
mean here — the same fact the sheet's Admin pill draws, and the same predicate
the UI uses to decide whether to offer the controls at all. Deriving both from
one fact is deliberate: what the sheet offers and what the database permits
cannot drift apart.

**Where the proof lives.**
`supabase/tests/rls/golf_group_membership_management.sql` (14 pgTAP
assertions) exercises a real Postgres, not `pg_policies` text. Run against a
local stack with the migration applied, all 14 pass; with both policies reverted
to their pre-migration shape inside the same transaction, exactly three fail
while the 2026-08-19 refusals and the two-statement creation order still pass.
A refusal-only suite would have passed against a predicate that blocks
everything — that trap is named in the 2026-08-19 migration's own verification
block, and the creation-order check is its pairing.

The suite records its own limit rather than overstating: the two departed-creator
assertions do NOT discriminate on the DELETE branch's participation clause. A
third control run with that clause alone removed still passes all 14, for the
measured reason above. They are a contract on the outcome, which currently holds
through two independent mechanisms.

**One trap worth carrying forward:** a DELETE denied by RLS removes zero rows
rather than raising, and counting the rows afterwards AS THE ACTING USER cannot
distinguish "the row is gone" from "the row is invisible to me" — the same
SELECT policy filters both. Those assertions take their counts with RLS off.

## Motion and busy state: the standards were already here (2026-09-07)

An owner ask — "make sure touch points have motion, make sure motion is good,
loading states, etc" — resolved into five gaps, and not one of them needed a
new idea. Each was a place where this repo had already decided the answer and
one Messages surface was not following it. **Read that as the rule: before
adding motion here, find where the repo already made the call.** The tokens
say slow, cinematic, never twitchy; `Skeleton.tsx` bans spinners on primary
data; the rail already runs `animate-fade-in-up`. Adding entrance animation
anywhere new re-opens the choppiness complaint that took three rounds to close.

**A loading state reserves the slot.** `Skeleton.tsx`'s header states the whole
contract: shape-matched blocks that hold the layout the real content will
occupy, a cream shimmer that stops under reduced motion, and `role="status"` +
`aria-busy` + an SR-only label on every group. The thread's loading branch drew
three raw `bg-surface-sunken` divs and satisfied none of it, in the same
directory as a rail branch that satisfied all of it. The thread skeleton now
alternates incoming/outgoing at the bubble's own geometry, avatar gutter
included — a placeholder that does not sit where the message will sit trades
one jump for two.

**Busy is not the same as disabled.** `Button` and `IconButton` both take a
`busy` prop that draws a spinner and sets `aria-busy`; `disabled` alone greys a
control out and tells you nothing. Two sheets here pass `busy=`; `GroupDetailsSheet`
set `disabled={busy}` on five controls and `busy=` on none. **The trap when
fixing this:** a single in-flight boolean cannot be forwarded to a control that
renders once per row — Add is per-candidate, and one flag spins every row at
once, claiming several requests are running when one is. `run()` carries an
optional key and `pendingKey` names the pressed action; singletons (confirm
remove, Leave) can take the plain boolean because only one ever renders.

**`Button`'s busy adds, `IconButton`'s busy swaps.** `Button` renders the
spinner ALONGSIDE children, so a fixed-size circular button with an icon child
gets two glyphs in one well — the composer's send button therefore draws its
own `Loader2` (`ToastStack`'s idiom) rather than taking the prop.

**A send in flight must not look like someone typing.** Three animated dots in
a chat mean "a peer is composing". `TypingIndicator` owns that vocabulary here,
and its comment records that `animate-bounce` on dots was tried and rejected.

**`transition-colors` silently disarms the press response.** Every Fairway
control's base carries `fwPress` (`controls/_internal.ts:62-63`): a 0.5px
settle plus `scale-[0.98]` on a spring curve. A className with a bare
`transition-colors` displaces the base's property list through `cn`, and
`transform` is in that list — so the press still fires but snaps, and the
spring easing governs nothing. On a phone, where hover never happens, that
press is the only feedback a tap gets. Name `transform` explicitly; do NOT
reach for `fwTransition` on a rail row, because it also transitions
`box-shadow` and a row shadow is exactly what the one-cadence pass removed.

**A raw `<button>` inherits none of this.** The recipient rows in both sheets
inline the four `fwPress` utilities and cite `_internal.ts:62-63` rather than
importing it: nothing outside `controls/` imports that module, and the
underscore is announcing a boundary. `messages.motionAndBusy.test.ts` pins both
halves against `_internal.ts` itself so the copy cannot drift from its source.

## Depth comes from the GROUND, and identity from one tint (2026-09-07)

Three rounds of "it looks flat" were answered by changing bubble shadows. The
shadows were fine. The thread's scroll region painted `bg-surface` (0.984) and
the incoming bubble painted `bg-elevated` (0.993): a bubble nine thousandths off
its own background, which no shadow can rescue. The artboards float bubbles over
the CANVAS. The region is `bg-canvas` (0.953) and the incoming bubble is
`bg-surface` — a 0.031 step, which is what `--fw-shadow-card` was drawn against.

`bg-surface` is also the correct bubble fill on its own terms. `Bubbles.dc.html:20`
and `Thread.dc.html:57` paint it `linear-gradient(180deg, oklch(0.989 0.013 87),
oklch(0.980 0.017 86))`, mean 0.9845 — `--fw-color-surface` to three places, and
inside the gradient's range. `--fw-color-elevated` overshoots the whole ramp, and
`design-tokens.css:118` is pointed about it: surface is "warm CREAM, not white …
never by being a cold white sheet (we keep coming back to this: no white cards)".

Avatar identity is one opt-in prop, not a palette. `Avatar` takes
`tone?: 'neutral' | 'accent'`, default `neutral`, so every existing caller across
the app is untouched. `accent` is `bg-accent-100` over `text-accent-700` —
`oklch(0.939 0.045 150)` and `oklch(0.488 0.124 150)`, byte for byte what
`Group.dc.html:28,49` and `Thread.dc.html:35` draw. Messages opts in on the 1:1
header avatar, the incoming message avatar, and the group stack's FIRST face;
the faces behind it stay neutral because the artboard fills them
`oklch(0.963 0.021 84)`, which is `surface-sunken` — the default already. One
hue, so "one accent, spent on meaning only" survives. Whether accent should
become the primitive's app-wide default is an open question for the owner, not
a call this lane made.

The incoming avatar renders on every incoming row, 1:1 included. It was gated to
groups on a width argument that does not survive measurement: 390px screen, 16px
padding a side, 32px column plus `gap-2` — 318px left against a 288px bubble cap.

## The day chip is a per-boundary separator, so it sits in flow (2026-09-07)

`Thread.dc.html:51`'s authored comment — "the day chip FLOATS over the thread on
glass, not inline in it" — describes a chip positioned against the SCROLL
CONTAINER at `top: 12px`: ONE chip pinned at the head of the pane, a current-day
indicator. Generalised into a per-boundary separator it became an absolute
element over a zero-height row and painted on top of the sender name of the
group beneath it. `Group.dc.html:44` is the artboard that matches a group thread
and draws the same chip `display: flex; justify-content: center; padding: 0 0
16px 0` — in flow, so it structurally cannot collide. The chip's material stays
Thread's glass, which `docs/archive/messages-v2-audit-2026-09/DECISIONS.md` froze; only the placement moved.

## Touch: the chips scroll without blur, and the bubble text never highlights (2026-09-09)

Owner report from a phone: the thread scrolls choppily, and a long-press opens
the reactions row correctly but also starts a text highlight when the hold lands
on the message text. Two causes, both in `MessageThreadPane.tsx`'s territory.

**Scroll.** G-50a (`docs/archive/messages-v2-audit-2026-09/DECISIONS.md`) costed the day chip's 22px glass blur
as "a single ~90×26px element" — one chip pinned at the head of the pane. The
2026-09-07 change above made it a per-boundary separator in flow, so a
200-message group thread scrolls dozens of them, and on iOS every
`backdrop-filter` element inside a scroller is its own compositing layer,
re-blurred on each frame. The chip now sets `backdrop-filter: none` under
`(pointer: coarse)` and keeps the tinted ground and pop shadow, the same call
`globals.css` already makes when it reduces glass blur on mobile. Desktop keeps
the frozen material. **Rule carried forward: nothing that scrolls inside the
thread gets a backdrop filter on touch.** The masthead, composer and reactions
sheet are pinned, so theirs stay.

**Selection.** The bubble turns `user-select` off on coarse pointers, but the
message text is a `<p>` inside it, and the Capacitor layer in `globals.css`
re-enables `user-select: text` on every `p` and `span` at `body.capacitor p`
specificity — higher than a single Tailwind class. Only the native app hits it,
which is why mobile Safari never showed it. A bubble-scoped
`body.capacitor [data-message-bubble] p, … span` rule now outranks the
re-enable; `MessageThreadPane.capacitorSelection.test.ts` pins its shape and
cascade order. Copy in the reactions row is what replaces selection, as before.

## Opening a thread at its newest message: arm, then pin (2026-09-07)

Two defects made a thread open at its OLDEST message once it was tall enough to
overflow, and they compounded. Both are closed; the shape of the fix is worth
keeping because either half alone leaves the bug.

**A pane with no layout must not decide anything.** On a phone the thread pane is
MOUNTED while the rail is still the visible half — the page auto-selects the
first conversation, so the opening layout effect runs against a container whose
`clientHeight` is 0. Writing `scrollTop = scrollHeight` there is `0 = 0`, a
no-op that looked like a completed pin, and the effect then spent its one-shot
`pendingInitialScrollConversationIdRef`. Tapping that same already-selected row
does not change `conversation.id`, so the effect never ran again. The effect now
ARMS the stick-to-bottom hold unconditionally — that is the intent, true with or
without geometry — and pins and spends the sentinel only when the container has
height.

**An effect that reads a ref from a conditional branch cannot be keyed on
something that never changes.** The stick-to-bottom `ResizeObserver` watches
`messagesContentRef`, which lives in the LOADED branch, so on a real open (always
`loading: true` at mount) it is null, the effect returns early, and
`[conversation?.id]` never changes to re-run it — the observer was never attached
in production at all. Its deps are `[conversation?.id, loading]` now. Revealing
the pane resizes the content from 0 to its real height, which is a growth event
like the late images and font swaps the observer already existed to handle.

The tell that this was two bugs and not one: switching conversations always
worked, because that DOES change the id. Only the auto-selected first open broke.
A test that renders with `loading: false` from the start cannot see either half.

## Hydration and read receipts (UI/UX audit W4, 2026-09-23)

- **HYD-01.** The warm-cache reads in `useGolfMessages`/`useGolfConversations`
  are gated on `useSyncExternalStore` (server snapshot `false`), so hydration
  renders the same empty state the server did (no #418). A client-only
  navigation still warm-starts on first render, and a hydrated mount repaints
  from cache in an effect. Test: `use-golf-messages.hydration.test.tsx` (SSR plus
  `hydrateRoot`).
- **DATA-01.** A thread that desktop FairwayMessages auto-selects is NOT
  marked read just by opening. `useGolfMessages(id, viewer, { deferMarkRead })`
  skips both the load-time mark and the on-arrival mark, and returns `markRead()`.
  FairwayMessages calls it on the first pointerdown or focus inside the thread
  pane, or when the user picks that thread in the rail. A thread the user
  chose marks read as before. Test: `use-golf-messages.defer-mark-read.test.tsx`.
- **CB-4 (owner pick, 2026-12-03).** Holding a conversation row on the phone
  shows a preview of it above the row's menu, without marking it read. Business
  rule: the preview never sends a read receipt, never moves `last_read_at` and
  never changes this device's own unread mark; only opening the thread (a tap on
  the preview, Open conversation) or Mark as read does. It reads only what the
  device holds: the thread's cached page (`messagesCacheKey`) when it is as new
  as the row, else the row's last message alone, never the network
  (`src/clubhouse/screens/messages/inbox/ConvPreview.tsx`). Test:
  `src/clubhouse/screens/messages/inbox/__tests__/conv-preview.test.tsx`.

## Known Risk Areas

- Announcement inline tasks can drift from task completion state if tasks and assignment tables are not read consistently.
- Push notification coverage is not guaranteed just because in-app/email records exist.
- Storage attachment rules can become a security issue if signed URL or path handling is loosened.
- Realtime messaging can pass static checks but fail through channel cleanup or participant filtering.

## Tests To Prefer

- `e2e/messages.spec.ts`
- RLS tests when conversation, message, announcement, recipient, or acknowledgement policies change.
- Browser/mobile checks for attachment send, announcement acknowledgement, and targeted-recipient views.

## Related Docs

- `memory/context/golfhelm-features.md`
- `memory/context/golfhelm-database.md`

Group participant requests are invalidated when conversation selection changes; late results and mutation refresh callbacks cannot overwrite the next conversation’s identity map. Empty membership clears stale members.

### Mobile navigation and refresh stability (2026-09-08)

Phone inbox entry does not auto-select a hidden conversation or mark it read.
Desktop keeps its adjacent-thread auto-selection. Background read-receipt
refreshes retain existing rail rows, and a failed refresh preserves the last
successful inbox. Reaction action bodies remain mounted through their exit
animation, scoped to the current conversation.

The shared floating bottom navigation reserves `--fw-mobile-nav-height`,
including its capsule margins and the home indicator; the inbox uses the same
measurement. More defers destination prefetch until its entrance finishes and
closes on a normal navigation tap. Shared app-shell and overlay paths remain
unmapped in `memory/registry.yml`; their visual contract is also recorded in
`.claude/rules/design-system.md` rather than implying that the messaging feature
owns every consumer.

Historical DM identities are resolved by user ID through the authenticated
conversation-membership boundary when roster-scoped profile reads cannot
resolve them. This does not broaden customer profile RLS, return email
addresses, or expose a general profile directory. A truly missing profile
keeps a generic member label.

## Clubhouse view (the Clubhouse UI flag in `config/feature-flags.yml`, 2026-09-29)

Behind the flag, `/golf/dashboard/messages` is a server page that renders the Clubhouse Messages view
(`src/clubhouse/routes/messages.tsx`) for coaches and players; otherwise it renders `FairwayMessages` as before.
The Clubhouse view reuses `useGolfConversations`, `useGolfMessages`, `useMessageReactions` and
`useMessageAttachments` unchanged, plus `createGolfConversation`, `createGolfTeamBroadcast` (coach groups),
`getGolfConversationParticipantIdentities`, `getGolfMessageAttachments`, `leaveGolfGroup`, `addGolfGroupMember`,
`getGolfGroupAddCandidates` and `getGolfConversationFiles`. The server loads only
the directory of who may be messaged (org coaches and active team players) and the team timezone. Players start
direct threads only, as in the Fairway sheet. Reactions render as icons (stored values unchanged).
Checklist and decisions: `docs/clubhouse/screens/messages.md`, `docs/clubhouse/PROGRESS.md` (D-13 to D-15).

Below 820px the same container renders a phone stack (`src/clubhouse/screens/messages/MessagesPhone.tsx`, spec
`docs/clubhouse/phone/messages.md`, D-44 to D-49): inbox, thread, details, new message. It adds no hook and one
read action.

Contract changes on 2026-09-29 (desktop and phone alike):

- **New groups include coaches (D-45).** A coach names the group first (CH-7104), then the container calls
  `createGolfTeamBroadcast` with the players, and `addGolfGroupMember` once for each chosen coach. The broadcast
  stays players-only on the server. A coach who can't be added leaves the group created and says so: "Group
  created, but Dan wasn't added" + "Add them from Details." (CH-7019). Whole team counts players and coaches.
- **The creator adds members (D-47).** Details offers Add only when `created_by` is the viewer, and the sheet lists
  `getGolfGroupAddCandidates`. Both actions go through `loadGolfGroupIOwn` in `src/app/actions/messages.ts`, which
  refuses a DM ("Only team group chats can change members") and anyone but the creator ("Only the group creator
  can change members") before the insert, which RLS bounds again (the three axes above). A failed add is CH-7018;
  a duplicate insert (`23505`) counts as done. Removing someone else is not offered in Clubhouse.

`getGolfConversationFiles(conversationId)` (D-48) lists a conversation's shared files for Details. It is HELD
(D-61, `docs/clubhouse/held/features/conversation-files.md`): unless `isClubhouseFor(role)` is true for the
caller it returns "Not available" before any read. Contract otherwise: the
caller must be a row in `golf_conversation_participants` for that conversation, checked before any attachment is
read (a stranger and a non-existent id both get "Not a participant"); the read runs on the RLS client; files on
deleted messages are filtered in the query, newest first, capped at 100; it returns metadata only (id, message id,
name, MIME type, size, sent at, sender), never a storage path or signed URL. Opening a file still goes through
`getGolfMessageAttachments` for that one message. Test:
`src/app/golf/actions/__tests__/message-attachments-conversation-files.test.ts` (7 cases: the HELD gate, non-participant and
signed-out refusals, metadata only, the deleted-message filter in the query, one conversation per call, a failed
read logged). A security review (2026-09-29) found no Critical or High issue.

**Queued: the attachment migration (owner, 2026-09-29).** The same review found two gaps that predate the
Clubhouse work, both confirmed live on 2026-09-29: the `golf_message_attachments` SELECT policy has no
`is_deleted` clause, so `getGolfMessageAttachments` still returns a storage path and a signed URL for a file on a
deleted message; and `anon` holds 7 table grants on `golf_message_attachments` (not exploitable today: every
policy is `TO authenticated`). The owner's decision: after Clubhouse, a forward-only migration revokes the `anon`
grants and excludes deleted messages from the SELECT policy. It is not written or applied yet; the owner decides
on apply (`docs/clubhouse/held/data/message-attachments-hardening.md`, `docs/clubhouse/PROGRESS.md` Data gaps).

**Foundation V2 classification (D-61, 2026-09-29).** D-45 (coaches in new groups) and D-47 (the creator adds
members) are EXISTING: they call `createGolfTeamBroadcast`, `addGolfGroupMember` and `getGolfGroupAddCandidates`,
which predate Clubhouse (79f6e1a07) and which Fairway's `GroupDetailsSheet` already uses; no server action or
query changed, and the policies they rest on are applied in production. D-48 is HELD-FEATURE, gated as above.

## Clubhouse premium audit, October 6

Quoted-message navigation uses the canonical Clubhouse reduced-motion hook,
so both OS reduced motion and live Animations off use immediate scrolling.
The keyboard-only Message actions alternative becomes visible when focused;
ordinary screen-reader labels stay hidden. Evidence and remaining reaction-menu
keyboard review are in `docs/clubhouse/PREMIUM_AUDIT.md`.

## Messages redesign (always on)

<!-- schema-drift-absent: golf_messages_redesign_v1 -->
The redesigned Clubhouse Messages is the only Messages. `MessagesScreen.tsx`
always wraps the screen in `data-ch-ms-v2`, which scopes the redesign's rules,
and `Messages.tsx` always runs the row mute read (`useRowMutes(…, true)`) and
the pins hook (`useConversationPins(…, true, …)`). The flag
`golf_messages_redesign_v1` is no longer read by the Messages code; there is no
flag-off Messages to fall back to.

Pins (`src/clubhouse/screens/messages/use-conversation-pins.ts`):

- `20261031150000_golf_conversation_pins.sql` is in the production ledger
  (verified 2026-11-15). `supabase/migrations/HELD.md` is authoritative for it.
- It adds `golf_conversation_pins`, `golf_pin_conversation`,
  `golf_reorder_conversation_pins` and the private topic `golf-pins:<user>`.
- The limit is 3 pins per team. The server's list is the truth.
- The hook still probes for the table: where it is missing (`42P01`,
  `PGRST205`, `PGRST202`) it stays quiet for five minutes and pins stay on the
  device (`src/clubhouse/screens/messages/pinned.ts`), with no error shown.

## Messages owner picks (MSG-1–3, 5–9, 3 Dec 2026)

Owner picks from the Messages tab options (`P007` 70103, 70104, 70702, 71302, 71403, 71502, 71807, 71808, 72002;
change note `docs/clubhouse/pages/P007-messages/changes/2026-12-03-owner-picks.md`). MSG-4 (reply from a
notification) was not picked.

- **Offline outbox (MSG-1, changes shell contract 10703 for message text only).** `src/lib/golf/message-outbox.ts`
  keeps a text written offline in localStorage under `golf.outbox:v1:<user>:<conversation>`. `useGolfMessages`
  draws it as a `waiting` row, and `drainMessageOutbox` sends the signed-in user's waiting entries oldest first,
  each under the id it was written with. That id becomes `golf_messages.id`, and a second insert of it is the 23505
  the action already reports as success (before any fan-out), so a message is never posted or pushed twice. The
  drain runs when the hook mounts with a signal, on every `online` event, when the app comes back to the front,
  before any new send, and on Send now. A send that fails on the wire stays waiting, a new send joins the queue
  rather than overtake it, and the drain tries again after a backoff (`DRAIN_BACKOFF_MS`); only a refusal becomes
  Not delivered. The drain runs only while Messages is open. `clearAllCachedResources` (every sign-out path) empties every outbox
  on the device. If storage refuses the write, the message is Not delivered as before (CH-1903). Attachments, edits
  and reactions are still refused offline.
- **Send states (MSG-3, MSG-5).** "Sending…" appears after a second unconfirmed (`thread/SendState.tsx`). A failed
  send reads "Not delivered" or "Couldn’t confirm it sent" under the bubble, with a red 44 px mark beside it that
  opens Try again and Delete message (Check the thread first when unconfirmed). The receipt says "Sent", never
  "Delivered". The held-notification line ("held until class ends") is not built: it depends on the class-hold
  migration `20261025070200`, which is not applied.
- **Badge and mute (MSG-6).** `countUnreadMessages` skips a conversation muted now (`isMutedParticipant`, the
  fan-out's rule; `readViewerParticipants` also selects `notification_level, muted_until`). The row's unread dot is
  hollow. A conversation only marked unread still does not feed the badge (device-local).
- **Inbox (MSG-2, MSG-9, MSG-7).** A player's inbox leads with one card for the announcements still waiting on
  their acknowledgement (`inbox/AckCard.tsx`). A busy group's preview starts "4 new". Each row has one composed
  `aria-label`. Arrivals in an open thread queue as appended lines in its polite log.
- **Desk keys (MSG-8).** Option-Down opens the next unread conversation in the rail's order, and Option-Up goes back
  (`inbox/next-unread-key.ts`). In a text field, the composer included, the keys are never taken.
