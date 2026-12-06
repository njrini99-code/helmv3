# Messages v2 build spec (authoritative checklist)

**Post-survey rule.** The code survey (GAP.md) raised owner questions whose
defaults CHANGE some items below. Where an item carries a "Default per Q-nn"
note, that note overrides the HTML-derived text in the same item. QUESTIONS.md
holds the full list.

Source of truth: `design/refresh/messages/redesign/clubhouse-messages.html`
(3,440 lines, owner artifact BXhxxNzJDAJLMoNXPjMpev, updated 2026-11-07; git
`fd42cc295b`). Where this file and the older lane docs
(`design/refresh/messages/01`-`08`, `SETTLED-4NOV.md`) disagree, the HTML wins;
open conflicts are in [QUESTIONS.md](QUESTIONS.md). Companion files:
[MOTION.md](MOTION.md) (every motion row), [GAP.md](GAP.md) (today's code vs
this list), [DATA.md](DATA.md) (schema), [PLAN.md](PLAN.md) (work packages).

The goal is to REPLACE today's Clubhouse Messages end to end, on phone and
desktop. "Today's code" already carries a Nov 4 generation of this design
(thread-v2, hold-lift, details-v2, pins hook, seen-by); the Nov 7 HTML moved it
again. Do not treat an old spec ID (`S-MSG.*`, `M-MSG-*`) as the authority: this
file is.

## How to read an item

```text
MSG-nnn  Title                                  [Pkg X]  [phone | desk | both]
  Ref:    the artifact hash that draws it (#<state>-<phone|desk>-<light|dark>[-reduce][-xxl][-w430][-w1280][-shot])
  Layout: exact values from the HTML/CSS (px are CSS px at Text Size k = 1; "k" scales type)
  Copy:   exact strings, in quotes
  States: loading / empty / error / long / unread / muted / group vs DM ...
```

- `Pkg` is the suggested owner (A inbox, pins, search; B thread, composer, send,
  typing, date pill, jump; C overlays; D polls, files, photos, details, mute,
  empty states, desktop layout). PLAN.md has the final file ownership.
- "Phone" is the 390 pt viewport (402 x 874 frame in the artifact, 390 x 844 in
  shot mode), with a 430 pt variant (`-w430`, 20 px edge). "Desk" is 1280 x 800
  (`-w1280`) or 1440 x 900.
- k = Text Size scale: Aa 1, Aa+ 1.12, Aa++ 1.26, XXL 1.353 (23/17). Every
  `calc(Npx * k)` below follows iPhone Text Size. The phone text floor is 12 px
  (Clubhouse audit F09): nothing under 12 px at k = 1.
- Hash route list (the artifact's `ROUTES`): inbox, unread, thread, team,
  typing, times, poll, votes, seen, hold, holdseen, react, attach, file, reply,
  jump, details, groupdetails, mute, empty, new, pollnew, edit, rowtyping,
  grouptyping, failed, long, longinbox, loading, datepill, toast, rowmenu,
  pinlimit, fresh. Each item names the closest hash.
- NOT PRODUCT (device simulation, do not build): the phone frame, island, status
  bar, home indicator, the proposal page header controls (Device / Theme /
  Reduce Motion / Text Size segs), the stage caption, Play buttons, and the
  drawn fake iOS keyboard (`kbHTML`, key pop, word suggestions). The keyboard
  BEHAVIOUR is product (MSG-307).

## Tokens (the artifact says it is built on Clubhouse's own tokens)

Artifact token to Clubhouse token. "NEW" means the HTML adds a value; the code
survey (GAP.md Part G token table) found that most of these were already added
on Nov 4, so the Clubhouse-token column says what exists. Only the rows marked
MISSING-TOKEN below need adding, in package B's foundation PR.

| Artifact `--a-*` | Light | Dark | Clubhouse mapping |
| --- | --- | --- | --- |
| page | #F2F0E9 | #0E120F | `--ch-grouped-bg` (design language: one flat page) |
| page-2 (wells, poll option, search) | #F6F4EE | #141815 | existing well/paper token |
| recv (their bubble, poll, surface) | #FFFEFB | #232925 | `--ch-bubble-theirs-bg` EXISTS (tokens.css:716, 969) |
| recv-ink | #1C1B18 | #F1ECDF | `--ch-text-primary` |
| sent (flat) | #155A39 | #1F6B45 | `--ch-bubble-mine-fill` EXISTS (tokens.css:717, 970); do NOT use `--ch-accent` (dark #23704A). Replaces the `--ch-bubble-mine-bg` gradient in Messages only (keep the token: Ask thread uses it); 5.7:1 with ivory in dark |
| sent-ink | #FDFCF8 | #F4EEDD | accent ink |
| surface / elev | #FFFEFB | #191E1A | card surface |
| glass | rgb(253 251 247 / .78) | rgb(22 27 23 / .74) | bars; blur 24, saturate 170%. MISSING-TOKEN: code has `--ch-glass-blur` 20 px and saturate 110%; the elevation test requires `var(--ch-glass-blur)` in every backdrop-filter, so add Messages-scoped blur 24 / saturate 170% values and append, do not substitute |
| glass-strong | rgb(253 251 247 / .90) | rgb(27 32 28 / .88) | composer, menus, reaction bar, attach, pills |
| ink-2 | #46433D | #D0C9B8 | secondary text. Name trap: this is `--ch-text-tertiary` (= `--ch-ink-600` / `--ch-crh-ink2`), NOT `--ch-text-secondary` |
| ink-3 | #5F5C55 | #ADA697 | tertiary text (times, day label). Name trap: `--ch-crh-ink4`; `--ch-ink-500` is wrong in dark (#BAB3A4). Today times use ink-2; the spec says ink-3 |
| accent-text | #155A39 | #7CC79B | links, actions |
| danger | #B3261E | #F28B7D | `--ch-flag` (Delete, Not delivered) |
| dot (typing marks) | #7A766C | #827D71 | `--ch-typing-dot` EXISTS (tokens.css:728, 979) |
| ring (own reaction, focus) | #8C703A | #C9AD74 | `--ch-ring-own` EXISTS (tokens.css:729, 980) |
| sw-off (switch off ring) | #8F8B81 | #827D71 | `--ch-switch-off-ring` EXISTS (tokens.css:730, 981; light is #8E8A80, 1/255 off, harmless) |
| scrim | rgb(28 30 24 / .22) | rgb(0 0 0 / .45) | overlay scrim. MISSING-TOKEN: `--ch-scrim` is rgb(20 20 18 / .36) and shared app-wide; add a Messages-scoped `--ch-scrim-msg` |
| card-shadow | `0 0 0 1px rgb(28 27 24/.07), 0 1px 2px rgb(28 25 18/.05), 0 8px 20px -12px rgb(28 25 18/.12)` | `0 0 0 1px rgb(255 255 255/.06), inset 0 1px 0 rgb(255 255 255/.04)` | the one card style. MISSING-TOKEN: `--ch-card-shadow` maps to the heavier `--ch-elevation-lifted`; add `--ch-card-shadow-flat` (or use `--ch-elevation-card`) scoped to Messages |
| float shadow | `0 0 0 .5px rgb(28 25 18/.10), 0 8px 24px -6px rgb(28 25 18/.22), 0 2px 6px rgb(28 25 18/.08)` | `0 0 0 .5px rgb(237 231 216/.12), 0 8px 24px -6px rgb(0 0 0/.6), 0 2px 6px rgb(0 0 0/.4)` | glass controls |
| bubble shadow (theirs) | `drop-shadow(0 0 .5px rgb(28 27 24/.24)) drop-shadow(0 1px 2px rgb(28 25 18/.05)) drop-shadow(0 6px 8px rgb(28 25 18/.06))` | `drop-shadow(0 .5px .5px rgb(0 0 0/.4)) drop-shadow(0 3px 6px rgb(0 0 0/.3))` | |
| bubble shadow (mine) | `drop-shadow(0 1px 1px rgb(11 58 37/.22)) drop-shadow(0 6px 10px rgb(11 58 37/.2))` + `inset 0 1px 0 rgb(255 255 255/.14)` | `drop-shadow(0 1px 1px rgb(0 0 0/.4)) drop-shadow(0 6px 10px rgb(0 0 0/.35))` | |
| attach tiles | Photos #2F7D4C, File #7F612A, Poll #155A39 | same | `--ch-attach-photos/-file/-poll/-glyph` EXIST (tokens.css:13-16); ivory glyph >= 4.5 on each, lowest 4.92 |
| well / chip | chip bg rgb(21 90 57 / .10), ink #155A39; dark rgb(124 199 155 / .12), #7CC79B | | chips are a 10% tint of their own colour |
| unread dot | #155A39 | #7CC79B | `--a-unread` |
| skeleton fill | `color-mix(in srgb, ink 9%, transparent)` | | no new token (ruling 14) |

Token gaps to add in B0 (everything else exists): `--ch-scrim-msg` (+ 14 px
blur, saturate 120%), `--ch-card-shadow-flat`, Messages-scoped glass blur 24 /
saturate 170%, `--ch-dur-keyboard` 480 ms and its `cubic-bezier(0.32, 0.72, 0,
1)` curve (`--ch-ease-sheet` exists, unused), `--ch-ease-spring-launch` and
`--ch-dur-spring-launch`, optional `--ch-bubble-mine-ink` (#FDFCF8;
`--ch-text-on-accent` is #FFFFFF), unread dot via `--ch-accent-ink` (today
`--ch-green-600`, dark off), and `--ch-glass`/`--ch-glass-strong` inside the
Reduce Transparency / Increase Contrast blocks (Q-42).

Glass recipe (chapter "Three layers"): 78% ivory, blur 24, saturate 170%,
hairline (0.5 px `--a-glass-rule`, rgb(28 27 24 / .10)) only when content is
under the bar (opacity transition 200 ms, never an animated shadow). Menus and
the reaction bar use 90% glass. The overlay behind a lifted bubble: blur 14 px
saturate 120% plus scrim, set once, never animated. Typeface: Instrument Sans;
page edge 16 px (20 on 430 pt phones); sentence case everywhere; no accent
left-border cards.

## Global (MSG-000)

**MSG-001 Text Size follows iPhone [both]** Ref `#thread-phone-light-xxl`. Every
type size is `calc(N px * k)`. Times column is `52 * k` wide, one line at XXL
("5:52 PM" 18 px tall at XXL); bar rows, segmented buttons (`30 * k` high),
chips and pills grow with k. Avatar initials are 0.38 of the coin (group-run
face 12 px floor). **MSG-002 Themes [both]** Ref `-light` / `-dark`. Every
colour above has a dark value; contrast table in MSG-901. **MSG-003 Reduce
Motion [both]** Ref `-reduce`. Zero motion except 120 ms crossfades (see
MOTION.md MOT-R). Loops stop: typing dots hold still at opacity 1, skeleton
pulse stops, segmented thumb jumps. **MSG-004 Edges [phone]** Ref `-w430`. Cards
(`.lcard`), inbox top, section labels, details, sheets, empty state: 16 px at
390, 20 px at 430. Thread side padding 12 to 16, composer 10 to 14, attach menu
left 12 to 16, jump right 14 to 18, root bar left 16 to 20, hidden time column
`right: -64k` to `-68k`. **MSG-005 Safe areas [phone]** Ref `-shot`. Numbers in
the HTML include the 54 px top and 34 px bottom safe areas; in the app they come
from `env(safe-area-inset-*)`. Shot-mode values (drawn minus inset): bar
padding-top 0 / min-height 50, inbox scroll top 74, thread pad-top 78 / pad-bot
70, datepill top 74, details top 78, newmsg top 74, empty 86/86, composer bottom
padding 8, attach bottom 58, jump bottom 66, toast top 58. **MSG-006 Phone top
bar is TODAY'S bar [phone]** The green `TopBar.tsx` / `PhoneBar` chassis is
unchanged: section switcher left, bell right, parchment sheet's 16 px rounded
lip below. Do not redesign it. Frame green #0A331F (night #08150E), on-green
ink #F4EEDD, soft #F0E9D6 at .86, champagne back link #DCCDA6 (dark #CDBB8E).
**MSG-007 Desktop shell is TODAY'S shell [desk]** 232 px green sidebar (team
switcher "Demo University / Men's golf", Home, CoachHelm, Calendar, Messages
[on, badge "3"], section "Team": Team Hub, Roster, Stats, Rounds, Qualifiers,
Recruiting) and the canvas sheet with its 56 px glass top bar (breadcrumb
"Messages", search `Search ⌘K` 240 x 34, bell with dot, Settings). Unchanged;
Messages fills the canvas. **MSG-008 Focus ring [both]** `:focus-visible` on
bubbles: 2 px `--a-ring` (#8C703A / #C9AD74), offset 3. Bubbles are
`tabindex=0`; Enter / Space opens the actions (MSG-400). **MSG-009 Press rule
[both]** Pressed rows wash (`--a-wash` rgb(28 27 24 / .05); dark rgb(241 236 223
/ .06)), never scale. Exception: a held bubble sinks to 0.97 (MOT-HOLD-1).
**MSG-010 Touch targets [both]** 44 minimum. Sheet close key is 40 drawn with a
44 target (`flex: none`). Desktop hover-bar keys are 27-28 (WCAG 2.5.8
exception, every action is also in the context menu and keyboard).

## Inbox: phone (MSG-1xx) [Pkg A]

**MSG-101 Phone root bar** [phone] Ref `#inbox-phone-light`. TODAY'S green bar
(MSG-006): `.tbar.root` min-height 104, padding 54 8 6 (left 16, 20 at 430);
switcher button "Messages" + chevron-down 16, 17k/600 on-green ink, min-height
44; bell 44 x 44 with count badge `b` 20 x 20 (12/600, `--a-frame` fill, 1.5 px
on-green ring; sample "2", aria "Notifications, 2 new"). Never moves with the
list. **MSG-102 Inbox page scaffold** [phone] Scroll padding-top 128 (shot 74),
bottom 40. `.inbox__top`: padding 0 16, flex column, gap 10, margin-bottom 4.
There is NO large title and NO context line on the phone inbox (the Nov 7 change
removed "N unread · Demo University Golf"). Top bar has no hairline. **MSG-103
Search + new message** [phone] `.srow` flex, gap 8. Search well: height 40,
radius 12, padding 0 11, bg page-2, inset well shadow `inset 0 1px 2px rgb(28 25
18 / .06)`, 17 px glass icon, label "Search" 16k, ink-2. New-message key beside
it: 40 x 40 circle, surface bg, card shadow, compose icon 19, accent-text, aria
"New message". **MSG-104 Filter segmented** [both] Ref `#unread-phone-light`.
Clubhouse `Segmented` size sm: three buttons "All", "Unread", "Groups" in a
recessed well (radius 16, padding 4, gap 4, margin 12 0 14, well gradient
`#D4CEBE > #DDD8CA > #E4DFD3`, dark `#0A0D0B > #0D110E > #101411`). Buttons:
height `30k`, padding 0 12, radius 12, 13k/500 (selected 600, ink #F9F7F1).
Thumb: radius 12, `linear-gradient(#1F6B45 0%, #0F4A2F 100%)` (dark `#2A7D53 > #1F6B45`),
raised shadow, `translateX((100% + 4px) * i)`. Group aria "Filter
conversations", buttons `aria-pressed`. Pressed button wash `color-mix(in
oklab, #155A39 11%, transparent)`. **MSG-105 Pinned card** [phone] Ref
`#inbox-phone-light`. `.lcard` (radius 16, card shadow, margin 0 16 12) titled
"Pinned" (header 17k/600 inside the card, hairline under it from x = 16).
`.pins`: 3-column grid, gap 6, padding 6 8 10. Each pin: column, gap 7, padding
10 4 9, radius 18, press wash. Face 62. Label below: first name (group: "Team"),
13k/500 ink, ellipsis. Team channel is always pinned first; up to two more
people. Max 3 on phone. **MSG-106 Pin bubblet** [phone] Each pin shows its
latest line above its face: absolute, top 2, left 50%, `translateX(-12%)`,
max-width 92, padding 4 8, radius 11, surface bg, card shadow + `0 4px 10px -4px
rgb(28 25 18 / .18)`, 11/500 (phone floor 12k), ink-2, single line ellipsis. The
third pin's bubblet anchors `right: -2px`, no translate. Samples: "Asking the
real…", "I can drive the…". Typing: three 5 px dots (gap 3, 1.2 s) replace the
text. Nothing shown if no latest line. **MSG-107 Recent card** [phone] Second
`.lcard` header "Recent" with small count (15k ink-2, right). Filter Unread:
header "Unread"; Groups: header "Groups". Pinned conversations are NOT repeated
in this card on the phone (the phone list filters out `pin`). Rows per MSG-109.
**MSG-108 Filtered empty** [phone] Header "Nothing here" and body `No unread
conversations right now.` / `No groups right now.` (padding 10 16 14, ctx style
15k ink-2). **MSG-109 Conversation row** [phone] Ref `#inbox-phone-light`. Grid
`auto / 1fr`, gap 12, padding 10 16. Face 44 (group: gradient coin
`linear-gradient(160deg,#1F6B45,#0B3A25)` with 50% icon: flag for the team
channel, users for groups). Line 1: name 16k/600 letter -.01em single line
ellipsis; time 13k/400 ink-3 tabular right. Line 2: preview, 15k, 2-line clamp,
ink-2 (unread: ink). Hairline 0.5 px from x = 16 to the right edge under each
row except the last. Unread: 9 px dot `--a-unread` before the name (margin 0 6 1
-1), preview ink. Muted: 13 px bell-off icon after the name (margin-left 4).
Press wash. Selected (desktop) `is-sel` wash. **MSG-110 Row typing** [both] Ref
`#rowtyping-phone-light`. While someone is typing, the preview line is replaced
by three 5 px dots (1.2 s loop, delays .16 / .32 s). Hides after 5 s without a
keystroke. Group copy defaults from 05: "Maya and Owen are typing" / "Several
people are typing" are NOT drawn in the HTML (dots only); see QUESTIONS Q-12.
**MSG-111 Row actions menu** [both] Ref `#rowmenu-phone-light`,
`#pinlimit-phone-light`. The trigger stays as today (`conv-context-menu`:
long-press on the phone, right-click on desktop; the artifact only draws the
opened menu). It opens a glass menu (236 wide, MSG-402 styling) anchored to the
row: "Open conversation", "Pin" (or "Unpin"), "Mark as unread", "Mute…", "Delete
conversation" (danger). At 3 pins "Pin" is dimmed (`aria-disabled`, `is-off`,
ink-3) with a second line "Pin up to 3". Menu `aria-label` "Actions for {name}".
Opens `scale .8 > 1` from its top-left, closes by 160 ms fade; below the row, or
above if it would pass the bottom 40. **MSG-112 Inbox loading** [both] Ref
`#loading-phone-light`. Five skeleton rows with widths
[[46,78],[38,64],[52,82],[34,58],[44,70]] %: coin 44 (desk 40), line 11k high /
sm 9k high at 75% opacity (margin-top 8), radius 6, fill = skeleton fill. Card
header is a 64 px bar. Host `role=status` aria "Loading conversations"; desk
shows context text "Loading conversations". Same card and row heights as the
loaded list so nothing moves when rows land. Pulse: opacity 1 > .55, 1.4 s
ease-in-out infinite; Reduce Motion: no pulse. **MSG-113 Long names in the
inbox** [both] Ref `#longinbox-phone-light`. Name "Qualifier group · Lonnie
Poole travel squad" and "Maya Ortiz-Castellanos" ellipsize to one line; preview
"Dana: You, Eli and Owen are in the 8:10 group, then Maya, Sam and Luca at 8:20"
clamps to two lines. **MSG-114 Inbox scroll** [phone] Rows scroll under the root
bar's lip; bar never changes. `is-scrolled` on the inbox top bar is a
desktop-only title affordance (`.ttl` fades 180 ms). **MSG-115 Inbox: search
results** [both] Search well is a field. The HTML draws only the resting well
(no results state). Default behaviour (QUESTIONS Q-07): typing filters
conversations by name and shows message hits (today's `message-hits.tsx`) in the
same Recent card style; no hits state reuses MSG-108 style with "No results for
{query}". **MSG-116 Inbox: error / retry** [both] Not drawn. Use the existing
`Retry` / `CrhStateBlock` pattern with today's copy; do not invent copy
(QUESTIONS Q-06).

## Inbox: desktop rail (MSG-12x) [Pkg A]

**MSG-121 Rail container** [desk] Ref `#inbox-desk-light`. 320 px column,
surface bg, right hairline 0.5 px. Scroll padding 0 0 24. **MSG-122 Rail head**
[desk] `.inbox__top` padding 18 16 4. Row: title "Messages" 26k/600 letter
-.034em (single line), new-message key (40, compose) at the right. Context line
`{n} unread · {m} conversations` (15k, ink-2, margin 2 0 12). Search well
(MSG-103 styling, 40 high). Segmented (MSG-104). **MSG-123 Rail sections**
[desk] Section labels "Pinned" and "Recent" (13k/600 ink-2, no uppercase, margin
14 0 4, padding 0 18). Pinned conversations appear as ordinary rows under
"Pinned" (no face grid on desktop). Filter keeps "Pinned"/"Recent" labels;
labels omitted when the group is empty. **MSG-124 Rail row** [desk] Margin 0 8,
radius 12, padding 9 10, face 40, no hairline separators, selected row wash,
name 16k/600, time 13k, preview 15k two lines. Unread dot, muted bell, typing
dots as MSG-109/110. Right-click opens MSG-111. **MSG-125 Rail empty** [desk]
Ref `#empty-desk-light`. "Messages" title, context line "No conversations yet",
search well; no list, no filter. **MSG-126 Rail loading** [desk] MSG-112 without
the card: section label placeholder 56 px wide, then the rows.

## Thread: chrome and layers (MSG-2xx) [Pkg B]

**MSG-201 Conversation bar: phone** [phone] Ref `#thread-phone-light`. TODAY'S
green bar chrome. Grid `44px minmax(0,1fr) 44px`, gap 4, padding 54 8 6,
min-height 104. Left: back key (44, chevron-left 24, aria "Back to Messages").
Centre (owner 2026-11-07 "center this"): `.who` button, face 36 + two lines
(name 17k/600 `short` name: first name, or short group name; role line 13k
`sub`, on-green soft), gap 10, text left-aligned, group centred between the
keys; aria "Details for {name}". Right: info key (44, aria "Details"). Tap name
or info opens Details (MSG-600). **MSG-202 Conversation bar: desktop** [desk]
Ref `#thread-desk-light`. Glass bar, 64 high, grid `1fr auto`, padding 10 14.
`.who`: face 36 + name 15k/600 (full name) over role 12.5k ink-3 (`sub`). Tools:
search key (aria "Search in conversation") and info key (aria "Details").
Hairline shows only when messages are under the bar (opacity, 200 ms). No back
key. Sub copy: DM "Junior"; team "11 members"; group "6 members". **MSG-203
Thread scroller** [both] Layers: page (flat), bubbles, glass controls. Phone:
`--pad-top` 132 (shot 78), `--pad-bot` 104 plus `--kb-pad` (keyboard height) ;
side padding 12 (16 at 430). Desk: pad-top 76, pad-bot 92, column `max-width:
760`, centred, side padding 28. The thread slides under the bar's lip and blurs
under the composer (composer backing gradient `inset -24px 0 0`, transparent to
page at 58%). Opens at the latest message. Pins to the bottom while you are
within 24 px of it (field grow, chips, keyboard) . **MSG-204 Bubble geometry**
[both] Radius 19; padding `7.5k 13k`; text 16k/1.32 (desk 15k), letter -.005em;
`overflow-wrap: anywhere`, `white-space: pre-wrap`; `user-select: none`,
`-webkit-touch-callout: none`; max-width 76% of the column (desk `min(520px,
72%)`). Theirs: bg recv, ink recv-ink, bubble shadow. Mine: flat sent, ink
sent-ink, lit top edge. Emoji-only message: no bubble, 40k, padding 0. **MSG-205
Runs and joins** [both] A run = consecutive messages from one sender, polls
excluded. 2 px between bubbles inside a run (`row` margin-top 2), 10 px before a
run (`.first`), 16 px before a bubble that carries reactions (`react-gap`). Join
corners 6 px: theirs top-left / bottom-left, mine top-right / bottom-right.
**MSG-206 Tail** [both] Drawn on the last bubble of a run only. SVG 18 x 20,
path `M0 0h12c0 9 1.6 14.5 6 20-5.2.3-9.8-.9-13.4-3.6L0 20z`, absolute bottom 0;
mine `right: -5`, fill = sent; theirs `left: -5`, mirrored (`scaleX(-1)`), fill
= recv. Photo bubbles have no tail. **MSG-207 Group names and faces** [both] Ref
`#team-phone-light`. In a group, others' messages: sender first name INSIDE the
first bubble of a run (`.bname`, 13k/600 ink-2, phone floor 12k, margin 0 0 1)
and a 30 px face (initials 12 px) in a 30 px slot beside the LAST bubble of the
run. Never on DMs and never on your own messages. Nothing sits on the page.
**MSG-208 Hidden times** [phone] Ref `#times-phone-light`. `.time` absolute,
`right: -64k` (-68k at 430), width `52k`, 13k/400 ink-3 tabular, bottom 6, one
line. Revealed only by dragging the thread left (MOT-THR-3). Desktop: time
appears on row hover (opacity 0 > 1, 150 ms). **MSG-209 Day marker** [both]
Plain centred text on the page, no chip: day 12k/600 ink-3 tabular, time 400
beside it (`Today <time>`), margin 22 0 8. Copy samples: "Thursday 4:12 PM",
"Today 7:05 AM", "Yesterday", "Wednesday", "Tuesday", "Monday". **MSG-210
Floating date pill** [both] Ref `#datepill-phone-light`. Absolute, centred, top
128 phone (shot 74) / 76 desk, z 19. Glass-strong, blur 16 saturate 160, float
shadow, padding 4 10, radius 999, 13k/500 ink-2. Shows the day whose marker has
gone above the pill's own spot; appears while scrolling, fades 1 s after you
stop. Never stacks on a marker: within `PILL_GAP` = 20 px of a marker (above or
below) its opacity follows the scroll down to 0 (`.linked`, transition none).
**MSG-211 Jump key** [both] Ref `#jump-phone-light`. 40 glass circle
(glass-strong, blur 18, float shadow), down-arrow 19 stroke 2.2, ink; phone
right 14 / bottom 100 (430: right 18; shot bottom 66); desk right 26 /
bottom 96. Appears when the reader is more than 0.9 of the scroller's height
above the
end. Count badge: top -6, right -4, min 20 x 20, padding 0 5, 12/700, accent
fill, ink accent-ink, 2 px page ring; counts messages that landed while away;
hides when within 8 px of the bottom. aria "Jump to latest". Rides the keyboard
with the composer. **MSG-212 Typing bubble: DM** [both] Ref
`#typing-phone-light`. A received-style bubble (radius 19, bottom-left 6),
padding 13 15, three 7 px dots (`--a-dot`), gap 4, one looping wave (1.2 s,
`cubic-bezier(.45,0,.55,1)`, dot 2 +.16 s, dot 3 +.32 s; translateY -3 at 28%,
opacity .4 > 1). `role=status`, aria "{First} is typing". Origin bottom-left. It
is a row at the end of the list. **MSG-213 Typing bubble: group** [both] Ref
`#grouptyping-phone-light`. SHARED-2: the typer's first name sits INSIDE the
bubble above the dots (`.bname`), column, gap 5, padding `7.5k 13 12`. One
bubble per typer, each with its own name. No caption under the bubble. Under
Reduce Motion dots hold still at opacity 1. **MSG-214 DM receipt** [both] Under
the latest message of mine only (not polls): plain caption text, no pill (the
Nov 15 audit's DM-05: no fill, ring or shadow, margin 4 2 0, tertiary ink,
right-aligned like iMessage's Read line). Copy: "Delivered" > "Seen 8:15 AM"
today, then dated as the inbox rail dates: "Seen Yesterday", "Seen Sat",
"Seen Sep 3".
Rises 4 px in AFTER the bubble lands (MOT-SEND-8); crossfades Delivered > Seen
180 ms. **MSG-215 Group receipt (Seen by)** [both] Ref `#seen-phone-light`.
Under my latest message in a group: button pill (padding 3 9 3 4) with up to 5
overlapping 16 px faces (overlap -4, 1.5 px surface ring) and text: "Seen by
**n** of m" or "Seen by everyone" (all other members read). No readers yet:
non-interactive pill "Delivered". Opens MSG-405. **MSG-216 Failed send** [both]
Ref `#failed-phone-light`. Under the failed bubble: danger-colour pill with 14k
alert icon and `Not delivered · **Try again**` (500, bold on Try again); tapping
it re-sends and toasts "Sending again". The bubble stays. (Today's string is
"Not sent"; Q-03.) **MSG-217 Edited marker** [both] "Edited" suffix inside the
bubble, 0.78em, opacity .75, margin-left 6. **MSG-218 Reply quote** [both] Above
the bubble: chip with `<b>You</b>` or `<b>{First}</b>` + the quoted text,
max-width 100%, margin 0 4 4, padding 5 10, radius 12, surface + card shadow,
13k ink-2, one line ellipsis. **MSG-219 Long content** [both] Ref
`#long-phone-light`. Name "Eli Brandt-Vanderhoeven", sub "Junior · Transfer from
Wake Forest"; a ~420-character message with a URL wraps inside the 76% column
(`overflow-wrap: anywhere`); header name truncates with ellipsis, keys stay 44.
**MSG-220 Photo bubble** [both] (Default per Q-41: reserve the frame from
metadata so an arriving photo does not grow the thread.) `.b.photo`, padding 3,
image 236 x 170, radius 16; `role=img` aria "Photo of …" (alt from the message);
the bubble aria "Photo from {First}"; holdable like text; reaction badge on the
corner. No tail. **MSG-221 File bubble** [both] `.b.file`: flex, gap 11, padding
10 14 10 10, min-width 230. Icon tile 40 x 46 radius 9, tint bg, type label
(9.5/700, e.g. "PDF", "MOV"); title 14k/600; sub 12k at .72 opacity ("Video ·
0:42", "Scorecard · 96 KB"); on mine the tile is white at .14. Holdable.
**MSG-222 Empty thread (hello)** [both] Ref `#fresh-phone-light`. Card (surface,
radius 16, card shadow, margin 16 0 12, padding 22 16 18) centred: face 72, name
19k/700, `{sub} · No messages yet` (15k ink-2), then three starter chips: "Can
you send me your card from today?", "Nice round. What clicked?", "Can we meet
before practice Monday?" (chip bg page-2, well shadow, 14k, radius 999, padding
8 12). Tapping a starter fills the field and focuses it; it NEVER sends.
**MSG-223 Thread loading / error** [both] Not drawn. Default: keep the existing
thread skeleton/retry from today's code with today's copy (Q-06). **MSG-224
Desktop hover bar** [desk] Ref `#thread-desk-light` (hover). On row
hover/focus-within a glass bar appears beside the bubble: `role=toolbar` aria
"Message actions", 5 keys 28 (glyph 15): Like (aria "Like"), Love, Laugh, Reply,
More ("More actions"). Position: top -18; theirs `right: -64`, mine `left: -64`.
Padding 3, radius 999, glass-strong blur 18. Not on polls. Hidden `opacity 0,
translateY(4px) scale(.96), pointer-events none`; shown opacity 1, none.
Like/Love/Laugh toggle a reaction; Reply sets the reply chip; More opens
MSG-400's menu.

## Composer (MSG-3xx) [Pkg B; attach menu MSG-312/313 in Pkg C]

**MSG-301 Composer pill** [both] One glass pill holds + , field, send key.
`.comp` absolute bottom, phone padding 8 10 30 (430: 8 14 30; shot 8), desk
padding 10 28 18. Pill: padding 5, gap 6, radius 24, max-width 760 centred,
glass-strong on the one glass (blur 20 saturate 140, MOTION-AND-VISUAL 4.1),
flat with the 1px control ring `--ch-field-ring` and on the page's own gutter
(the Nov 15 audit's DM-07; it was the gutter less 6 with the float shadow);
focus-within ring `0 0 0 1.5px color-mix(in oklab, accent-text 55%,
transparent)`. **MSG-302 Plus key** [both]
36 circle, page-2 fill, ink-2 icon, aria "Add photo, file or poll",
`aria-expanded`. Open state: icon rotates 45 degrees (MOT-ATT-1). It is the
origin of the attach menu. **MSG-303 Field** [both] Textarea, 1 row, placeholder
"Message {First}" (DM) or "Message {short group name}" (e.g. "Message Demo
University Golf"), aria "Message", 16k/1.32, min 36 high, max 132 (six lines,
then scrolls), padding 8 4 7. Height changes without animating. Placeholder
ink-2. **MSG-304 Send key** [both] 36 circle, flat accent, up-arrow 18 stroke
2.4, aria "Send". Exists ONLY when the field has text or a file/poll is pending
(springs in on `pop`, shrinks away when empty). Nothing on the right while empty
(no mic). It must not take focus from the field (pointerdown prevented when the
keyboard is up). Enter sends; Shift+Enter newline; not during IME composition.
Default per Q-33: a second plain-text send is allowed while the first is still
saving (today `!sending` blocks it, which makes MC-01 impossible); attachment
recovery states keep the gate. **MSG-305 Chips above the field** [both] Ref
`#file-phone-light`, `#reply-phone-light`, `#edit-phone-light`. `.comp__files`
padding 4 4 6 46. Chip: radius 12, surface + card shadow, 12.5k/500, padding 6 8
6 6. File chip: 28 x 32 tile + file name ("Lineup · Saturday.pdf") + remove key
(26, aria "Remove file"). Reply chip: reply icon + "Replying to {First}" /
"Replying to yourself" + cancel (aria "Cancel"). Edit chip: pencil + "Editing
message". The chip rises 12 px on `smooth` (MOT-ATT-3); the thread keeps the
latest message in view. **MSG-306 Edit flow** [both] Edit fills the field with
the message text, shows MSG-305 edit chip, focuses. Send replaces the text in
place, adds MSG-217 "Edited", flashes the bubble opacity .4 > 1 over 260 ms; no
new bubble. **MSG-307 Keyboard behaviour (phone)** [phone] Product behaviour,
not the drawn keyboard. The composer and the jump key rise by the keyboard
height and the thread's floor rises with them; if you were at the latest message
it stays just above the field. The app's real keyboard drives it
(`--keyboard-height`, `body.keyboard-open`, CapacitorProvider
`keyboardWillShow`). 480 ms `cubic-bezier(0.32, 0.72, 0, 1)`. Sending never
drops the keyboard; tapping the thread or going back lowers it on the same
curve. Reduce Motion: composer moves at once. The artifact's fake keyboard is
316 high with a 294 lift; use the real value. **MSG-308 Desktop composer**
[desk] Same pill, padding 10 28 18, no keyboard. Plus menu opens above the plus
(MSG-312). **MSG-309 Starters fill** [both] See MSG-222. The composer's `pop`
scale .98 > 1 on `comp__in` when a starter fills it. **MSG-310 Draft** [both]
Unsent text per conversation survives navigation (today's `drafts.ts`); not
drawn, keep behaviour. **MSG-311 Composer states not drawn** [both] Closed /
read-only conversation, offline queue, permission denied: not drawn; keep
today's behaviour and copy (Q-06). **MSG-312 Attach glass menu** [both] Ref
`#attach-phone-light`. Absolute in the thread page: width 240, padding 6, radius
22, glass-strong, blur 28 saturate 170, float shadow; phone left 12 (430: 16),
bottom 92 (shot 58); desk left = the plus key's left (margin-left 0), bottom 84.
Transform origin 18px 100%. Three rows, min-height 46, radius 15, gap 12,
15k/500: tile 32 radius 10 with ivory glyph 17 stroke 2, label "Photos"
(tile #2F7D4C, image icon), "File" (#7F612A, file), "Poll" (#155A39, poll). No
camera
row, no announcement row (owner 31 Oct): Photos offers the camera on iPhone by
itself. Closes on outside pointerdown, Escape, plus key, or a pick. `role=menu`.
**MSG-313 Attach picks** [both] Photos opens the system picker (native). File
opens a file picker; the picked file becomes the chip (MSG-305), send makes a
file message. Poll closes the menu and opens the new poll sheet (MSG-504).

## Overlays: hold, reactions, menus, sheets (MSG-4xx) [Pkg C]

**MSG-401 Hold to open (phone)** [phone] Ref `#hold-phone-light`. Press a bubble
(or photo/file): sinks to 0.97 (110 ms), at 450 ms lifts with a haptic
(`haptic('press')` per ruling 22; the MOT row says "medium impact", Q-02).
Release or a move over 8 px before 450 ms cancels (back to 1 in 280 ms).
Desktop: right-click, Enter / Space on a focused bubble, or More on the hover
bar open the same overlay. Double-click / double-tap Likes (MSG-408). **MSG-402
Lift overlay** [both] Ref `#hold-phone-light`. `role=dialog` aria "Message
actions". A scrim with 14 px blur and saturate 120% behind; the REAL row's copy
lifts (`scale 1.02`, moving up/down as needed so bar and menu fit: top safe 60
phone / 12 desk, bottom safe 36 phone / 12 desk); the thread row hides while
lifted. Bar sits 56 px above the bubble top, menu 10 px below its bottom; mine
right-aligned to the bubble's right edge, theirs left-aligned; clamped 8 px from
the edges. Time, hover bar and receipt are hidden inside the lifted copy. Tap
scrim or Escape dismisses; focus returns to the bubble. First reaction key takes
focus. **MSG-403 Reaction bar** [both] `role=toolbar` aria "React". Glass-strong
pill, padding 5, gap 2, blur 24 sat 170, float shadow, growing from the bubble's
top corner (origin 100% 100% mine / 0% 100% theirs). Six 40 px keys, glyph 22
stroke 1.8, accent-text: Like, Love, Laugh, Celebrate, Surprised, Thanks (aria
labels exactly these; keys `like love laugh party wow thanks`). A key the viewer
already used is `on` (accent fill, accent-ink). Picking dismisses the lift, then
applies/toggles the reaction (badge pops). **MSG-404 Message menu** [both]
`role=menu`, width 236, padding 6, radius 18, glass-strong blur 24 sat 170,
float shadow; origin 100% 0 (mine) / 0 0 (theirs). Rows min-height 42, padding 8
12, radius 12, 15k/500, trailing 19 px icon ink-2. Order and copy: "Reply"
(reply icon); "Copy" (copy; text messages only); "Edit" (pencil; mine and text
only); separator; [group AND mine: **Seen by row**: "Seen by" (eye icon) over a
stack of up to 6 faces (20 px) and `{n} of {m} · {m-n} not yet`]; separator;
"Delete" (trash, danger, mine only). Photos/files/polls: Reply (+ Delete if
mine). Copy toasts "Copied". Delete: row fades `scale .92` over 180 ms, the list
glides on `smooth`, toast "Deleted for everyone". Default per Q-29: the HTML
deletes at once, but today's confirm Modal (CH-7501, quotes the message) STAYS;
the fade and the toast follow the confirm. Reply: MSG-305 chip. Edit: MSG-306.
Seen by row opens MSG-405. **MSG-405 Seen by sheet** [both] Ref
`#seen-phone-light`. Sheet (MSG-407), header title "Seen by", subtitle `{n} of
{total} · {first 46 chars of the message}…`, close key. Groups (`vgroup` cards):
"Seen" with count, rows: face 32, name, role small, right-aligned time (13k
ink-3, e.g. "7:06 AM", fallback "Just now"); "Not seen yet" with count, rows
with right text "Hasn't opened this chat" (the group is omitted when everyone
has read). **MSG-406 Reaction badges** [both] Ref `#react-phone-light`. Badge:
26 high, min-width 26, padding 0 6, gap 3, radius 999, glyph 14 stroke 2, count
11.5k/600 tabular (phone floor 12k) shown only when more than 1. Position
absolute `top: -14`; on THEIR bubble `right: -10`, on MINE `left: -10`; several
kinds sit side by side gap 3. Colour (owner rule 2026-10-08, the Part 2 CSS and
codemap, which win over the c-react prose, Q-01): on a theirs bubble green fill
(accent) + accent-ink glyph; on mine ivory (elev) fill + accent-text glyph with
a `0 0 0 2px page, 0 0 0 3px rgb(21 90 57 / .2)` halo. YOUR reaction carries the
champagne ring (`outline 2px --a-ring, offset 1px`) on a 4 px page-colour halo.
Tooltip (`title`): `{Label}: You, Maya` (names joined ", "). A bubble with
reactions gets 16 px top margin. **MSG-407 Sheet system** [both] Phone: bottom
sheet, left/right/bottom 0, radius 20 20 0 0, surface, float shadow, max-height
78%, grabber 36 x 5 (hair), header padding 10 18, `h4` 17k/700, sub 15k ink-2,
body padding 2 16 34. Desk: centred 400 px, radius 20, no grabber, max-height
82%. `role=dialog aria-modal`; scrim = MSG-402 overlay; close key `ibtn solid`
40 (44 target) aria "Close". Dismiss: scrim tap, close key, Escape, phone drag
from the grabber/header (follows the finger; closes past one third of its height
or a flick faster than 0.5 px/ms; pulling up rubber-bands `-sqrt(|d|) * 2.2`).
**MSG-408 Double-tap Like** [both] Double-click / double-tap on any bubble
toggles Like for the viewer; badge pops. **MSG-409 Toast** [both] Pill,
glass-strong, blur 18, float shadow, 13/600 ink, padding 9 14, absolute centred,
top 62 phone (shot 58) / 18 desk, `role=status`. Copy list: "Copied", "Deleted
for everyone", "Sending again", "Reminder drafted. It sends only when you tap
Send", "Unmuted", "Muted for 8 hours" / "Muted for a week" / "Muted until I turn
it on" (the artifact builds this by lower-casing the choice, which prints "Muted
until i turn it on": a prototype slip). Default per Q-31 (supersedes Q-13): one
toast per action with the HTML wording "Muted for 8 hours" / "Muted for a week"
/ "Muted until I turn it on"; today raises two toasts. Hides after 5 s (constitution Article XVII: at least 5 s; was 1.7 s until the component behaviour audit, 2026-12-03) (fade
200 ms); a new toast fades the old in 120 ms. **MSG-410 Popover menu primitive**
[both] Used by row actions (MSG-111) and Mute (MSG-603): MSG-404 styling,
anchored below the trigger (left clamped 8 px) or above when it would pass the
bottom 40 and there is 60 above; transparent scrim; 160 ms fade out; items
`role=menuitem`; disabled items `aria-disabled`.

## Polls, files, photos (MSG-5xx) [Pkg D]

**MSG-501 Poll card** [both] Ref `#poll-phone-light`. Width 272 (desk 330),
padding 14 14 12, radius 20 (mine: bottom-right 6), bg recv, bubble shadow;
never in a run, no tail, never carries the receipt. Header: poll icon 14 + `Poll
· Choose one` or `Poll · Choose any` (13k/600 ink-2, sentence case). Question
17k/600. Footer `{total} vote(s) · {closes}` (13k ink-2; copy sample "3 votes ·
Closes Sunday 8 PM", "1 vote") and a "See votes" link button (12.5k/600
accent-text). **MSG-502 Poll option** [both] Button, grid `22px 1fr auto`, gap
10, min-height 44, padding 8 10, margin 0 0 6, radius 12, page-2 bg + well
shadow, `aria-pressed`. Behind the label a fill bar `scaleX(share)` (origin
left; accent 10%, yours 20%). Left: 20 px ring (1.5 px inset ink-2); checked:
accent fill + check drawn (stroke dash 20 > 0). Label 14k/500; a "Most votes"
chip (12k/600, radius 7, 10% tint, margin-left 6) only on a sole leader with at
least one vote. Right: up to 3 voter faces (18 px, overlap -5, 1.5 px ring) with
YOUR face first, then the count 13k/600 tabular. Counts change at once.
**MSG-503 Voting** [both] Ref `#vote-phone-light`. Tap a choice: ring fills,
check draws, every bar glides to its new share together (scaleX), your face pops
into the stack. Tap your choice again to clear it. Single choice switches.
"Choose any" (multi-select) is labelled in the header but its tap behaviour is
not drawn (Q-08). **MSG-504 New poll sheet** [both] Ref `#pollnew-phone-light`.
Sheet header: "Cancel" (text key), title "New poll", "Send" (text key, 600).
Body: labelled inputs "Question", "Choice 1", "Choice 2", "Choice 3"
(placeholder "Add a choice"), each min-height 44, radius 12, well bg, focus ring
2 px accent-text; a `lcard` with a row "Allow multiple answers" (switch 44 x 26;
off ring 1.5 px `--a-sw-off`; on = accent) and a row "Closes" with value "Sunday
8 PM". Send posts a poll message (closes the sheet first). **MSG-505 Votes
sheet** [both] Ref `#votes-phone-light`. Title "Votes", sub = the question. One
`vgroup` card per choice: header = choice text, right "`{n} · {pct}%`", 3 px
accent-text bar along the bottom at `{pct}%`; rows = voters (face 32, name,
role); a choice with none shows "No votes yet". Final card "Hasn't voted" with
count: team members who have not voted, coaches excluded; footer text key "Draft
a reminder". Draft a reminder closes the sheet, fills the composer with
"Reminder: vote in the practice round poll by Sunday 8 PM." (the artifact
hard-codes the poll name; Q-09), focuses it, toasts "Reminder drafted. It sends
only when you tap Send". It never sends itself. **MSG-506 Closed poll** [both]
Not drawn. Today's `polls.tsx` shows "Final" when closed; keep it (Q-08).
**MSG-507 Poll states not drawn** [both] Loading, error, vote-failed: keep
today's behaviour; no new copy.

## Details and mute (MSG-6xx) [Pkg D]

**MSG-601 Details: phone page** [phone] Ref `#details-phone-light`,
`#groupdetails-phone-light`. A pushed page on today's green bar (`is-flat`):
left "Back" (chevron + text, champagne link #DCCDA6, 17k, aria "Back to
conversation"), centre title "Details" (17k/600 on-green), right empty. Scroll
padding-top 132 (shot 78), sides 16 (430: 20), bottom 40. **MSG-602 Details:
desktop column** [desk] Ref `#details-desk-light`. A 300 px column to the right
of the thread (grid `320px 1fr 300px`; closed `0px`), surface bg, left hairline
0.5, content pinned to the column's right edge (300 wide) so it slides in from
the window edge, scroll padding 20 14 30. A close key (aria "Close details") at
the top right. Opens from the bar's info key or name; the thread narrows and
stays on the latest message. Opening/closing: MOT-DET-2. **MSG-603 Header
block** [both] Face 84 (desk 64), name `h4` 22k/700 (desk 18k), sub 15k ink-2:
DM "Junior · Demo University Golf"; team "Team channel · 11 members"; group
"Group · 6 members"; muted appends " · Muted". **MSG-604 Quick actions** [both]
Four-up grid, gap 8, each a card (radius 14, card shadow, padding 10 2 9, icon
20 accent-text, label 13k ink-2): "Mute" (bell) [on state: label "Muted",
bell-off, accent fill, ink accent-ink], "Search" (search; "Search in this
conversation"), "Files" (file; "Files shared here"), and "Add" (user-plus,
groups) or "Profile" (user, DMs; shown to a COACH viewer only, ruling 20: for a
player it would link to a teammate's stats). Mute opens MSG-410 with "For 8
hours", "For a week", "Until I turn it on" (Q-31: today's rows read "Mute 8
hours" / "Mute a week"; adopt these labels and update the pinned tests on
purpose); choosing sets muted, toasts once, the action turns green (`pop` .92 >
1). Tapping a muted conversation's "Muted" unmutes with toast "Unmuted".
**MSG-605 Members card** [both] Ref `#groupdetails-phone-light`. Card "Members"
with count right (accent-text). Rows (min-height 52, face 32): name ("You" for
the viewer), role line (e.g. "Head Coach", "Junior"); chip "Coach". Default per
Q-35: no "Captain" chip (no data source). First 6, then a "Show all {n}" row
(accent-text). Group and team DMs differ: DMs show MSG-606 instead. **MSG-606
Class status card (DM)** [both] Ref `#details-phone-light`. Card "Class status":
status dot (green, `--a-unread`) + "No classes today. Next: Monday 9:05 AM,
Statistics". Players only; privacy-gated (DATA.md). **MSG-607 Photos and files
card** [both] Card "Photos and files" with a "See all" link (accent-text 500) at
the right of the header. Tiles: 3 columns, gap 4, padding 12, square, radius 10
(six shown). Below: file rows with a 32 px tile (chip bg), name and meta (`PDF ·
96 KB · Today`, `PDF · 41 KB · Oct 27`). Samples: "Back nine · Lonnie
Poole.pdf", "Wedge ladder plan.pdf"; group "Qualifier pairings.pdf" (`PDF · 212
KB · Thursday`), "Travel itinerary.pdf" (`PDF · 88 KB · Oct 24`). **MSG-608 Mute
states** [both] Ref `#mute-phone-light`. Muted: details sub " · Muted", quick
action on, inbox row shows the bell-off icon (MSG-109). Expiry (8 hours / a
week) returns the conversation to unmuted automatically. **MSG-609 Details:
loading / error / long** [both] Not drawn. Long member lists use "Show all {n}".
Keep today's skeleton/retry.

## Empty states and new message (MSG-7xx) [Pkg D]

**MSG-701 First run (no conversations)** [both] Ref `#empty-phone-light`,
`#empty-desk-light`. A centred card (max-width 360, padding 26 20 20, radius 16,
card shadow, gap 10): illustration 168 x 120 (two bubbles on a shadow ellipse;
recv paper + green bubble with a flag), `h4` "No conversations yet" (20k/600),
body "Message a player, a coach or the whole team. Everything stays inside Demo
University Golf." (15k ink-2, max-width 280; team name is the viewer's team),
primary pill "Start a conversation" (compose icon 18, 44 high, accent, padding 0
18, 15k/600), ghost "Message the team" (accent-text 14.5k/600). Phone: root
bar + card, content padding-top 140. Desktop: card fills the pane, rail shows
MSG-125. A still card: nothing loops. (CH-7301 is not shown; it was a design
annotation.) **MSG-702 New message page** [both] Ref `#new-phone-light`,
`#new-desk-light`. Phone bar: left text key "Cancel", centre title "New
message". Desktop bar: title "New message" left, "Cancel" right. To field card:
"To:" (16k ink-2) then tokens then a blinking caret (1.5 x 20 accent-text, 1 s
steps), min-height 52, padding 12 16. Token: face 22 + name, bg chip tint, ink
accent, 600, radius 999. "Suggested" card: header "Suggested" with small
"Players you haven't messaged"; rows = face 32, name, role (button). As you
type, non-matching rows dim to .35. **MSG-703 Pick a person** [both] Picking
turns the name into a token (scale .8 > 1 on `pop`), waits 520 ms (200 under
Reduce Motion), then opens the conversation (phone: new thread page fades in 220
ms over the form; desk: pane swaps, rail refreshes). If a conversation exists it
opens it; otherwise MSG-222. **MSG-704 No team / no access** [both] Not drawn
(`MessagesNoTeam.tsx`); keep.

## Desktop layout (MSG-8xx) [Pkg D]

**MSG-801 Three panes** [desk] (Default per Q-32: the grid must also apply at
the drawn 1280 viewport; today it needs a 1101 px canvas, about a 1349 px
viewport.) Ref `#thread-desk-light`, `#details-desk-light`. Canvas grid: rows
`56px 1fr`; columns `320px | 1fr | 0px` (`has-details`: `320px | 1fr | 300px`);
the top bar spans all columns. Rail (MSG-121), pane (thread or new message or
empty), details (MSG-602). The details column opening is the one layout
animation in Messages (MOT-DET-2). **MSG-802 Desktop-only behaviour** [desk] No
drag-for-times (hover time instead), no fake keyboard, hover bar (MSG-224),
right-click opens actions, Escape closes overlays in order (lift, sheet,
popover, attach), selected rail row wash. **MSG-803 Desktop pane switch** [desk]
Opening a conversation from the rail swaps the pane: thread content fades/rises
(opacity 0 > 1, translateY 6 > 0, 260 ms); selected rail row updates and clears
unread. **MSG-804 Narrow viewport** [desk] Below the desktop breakpoint the
phone layout applies (existing `useChPhone` behaviour); the width where two
panes become one is not drawn (Q-32 supersedes Q-10: lower the three-pane
threshold so 1280 works).

## Cross-cutting acceptance (MSG-9xx) [all packages]

**MSG-901 Contrast** [both] WCAG 2.2: 4.5:1 text, 3:1 marks. The artifact's
table (light | dark): your bubble text #FDFCF8 on #155A39 | #F4EEDD on #1F6B45;
their bubble text #1C1B18 on #FFFEFB | #F1ECDF on #232925;
names/previews/meta #46433D on #FFFEFB | #D0C9B8 on #191E1A; times #5F5C55
on #F2F0E9 | #ADA697 on #0E120F; day label and Seen-by pills #46433D on #FFFEFB | #D0C9B8
on #191E1A;
context line #46433D on #F2F0E9 | #D0C9B8 on #0E120F; bar title #F4EEDD
on #0A331F | on #08150E; back link #DCCDA6 on #0A331F | #CDBB8E on #08150E;
desktop
bar title and placeholder on glass; links #155A39 on #FFFEFB | #7CC79B
on #191E1A; "Most votes"/Coach chips #155A39 on tint | #7CC79B; poll text on
your
bar; menu text over the blurred thread; Delete #B3261E | #F28B7D; reaction mark
(3:1) #155A39 on #FFFEFB; reaction on a paper bubble #FDFCF8 on #155A39; unread
dot (3:1); typing dots (3:1) #8F8B81 old, now #7A766C / #827D71; avatar
initials #FDFCF8 on the lightest coin. Rejected: ivory on #2A7D53 in dark.
**MSG-902
Avatars** [both] Default per Q-30: keep today's neutral coins (5 Nov ruling in
`ui/Avatar.tsx`); do not touch Avatar. The HTML draws flat coins `--h1` (per
person) with `inset 0 1px 0 rgb(255 255 255 / .22), inset 0 -1px 0 rgb(0 0 0 /
.12), 0 1px 2px rgb(28 25 18 / .15)`; initials 0.38 of the size, 600. Sizes by
job: Details 84, Pinned 62, List 44 (desk 40), Header 36 (the anatomy figure
says 40), Group run 30, Voters 18, Seen faces 16, Menu seen faces 20, member
rows 32, token 22. **MSG-903 Aria labels** [both] Keep the labels quoted above;
additionally `role=status` on typing, toast and skeleton; `aria-pressed` on
filters, options and Reduce-style toggles; `aria-expanded` on the plus key;
`aria-modal` on sheets. **MSG-904 Motion check** [both] The page's own check
(`#motion-check`, 11 cases) must pass in the app's equivalent; see MOTION.md
section "Acceptance cases". **MSG-905 Rules kept** [both] No accent left-border
cards; text follows Text Size; page edge 16 (20 on large phones); nothing
changes what shot tracking collects; red still means under par in golf data
(Delete/failed use `--ch-flag`).
