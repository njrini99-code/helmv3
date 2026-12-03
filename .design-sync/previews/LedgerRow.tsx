import * as React from 'react';
import { Avatar, LedgerList, LedgerRow } from 'helmv3';

const noop = () => {};

/** Plain rows: no href or onClick, so no chevron and no press tint. The trail is the right-aligned figure. */
export const Plain = () => (
  <LedgerList label="Season figures">
    <LedgerRow title="Scoring average" meta="12 counting rounds" trail="72.4" />
    <LedgerRow title="Best round" meta="Oak Hollow CC · Oct 3" trail="68" />
    <LedgerRow title="Fairways hit" meta="Last 5 rounds" trail="64%" />
  </LedgerList>
);

/** With href the whole row is a link: it draws the chevron and tints on press. */
export const Linked = () => (
  <LedgerList label="Recent rounds">
    <LedgerRow lead="Oct 3" title="Oak Hollow CC" meta="Maya Okafor · 18 holes" trail="71" href="/rounds/oak-hollow-oct-3" />
    <LedgerRow lead="Sep 28" title="Pinehurst No. 2" meta="Dylan Brooks · 18 holes" trail="74" href="/rounds/pinehurst-sep-28" />
    <LedgerRow lead="Sep 21" title="Oak Hollow CC" meta="Sofia Nakamura · 9 holes" trail="37" href="/rounds/oak-hollow-sep-21" />
  </LedgerList>
);

/** With onClick the row is a button (it opens a sheet rather than a page). An Avatar is the usual lead for a player. */
export const PlayerRows = () => (
  <LedgerList label="Needs a look">
    <LedgerRow lead={<Avatar id="p4" name="Theo Marchetti" />} title="Theo Marchetti" meta="No round posted in 14 days" onClick={noop} />
    <LedgerRow lead={<Avatar id="p3" name="Sofia Nakamura" />} title="Sofia Nakamura" meta="Scoring average up 2.1 strokes" trail="75.8" onClick={noop} />
    <LedgerRow lead={<Avatar id="p1" name="Maya Okafor" />} title="Maya Okafor" meta="Qualifier round to confirm" trail="71" onClick={noop} />
  </LedgerList>
);

/** `current` marks the row happening now or selected: its lead and title take the green. */
export const Current = () => (
  <LedgerList label="Tee times, Pinehurst No. 2">
    <LedgerRow lead="8:00" title="Maya Okafor, Sofia Nakamura" meta="Hole 1 · finished" trail="F" href="/qualifier/group-1" />
    <LedgerRow lead="8:10" title="Dylan Brooks, Theo Marchetti" meta="On the course · thru 11" trail="+2" href="/qualifier/group-2" current />
    <LedgerRow lead="8:20" title="Group 3" meta="Hole 10 · not started" href="/qualifier/group-3" />
  </LedgerList>
);

/** Title only, with an optional value in the trail: a settings list. */
export const Settings = () => (
  <LedgerList label="Team settings">
    <LedgerRow title="Team name" trail="Demo University Golf" href="/settings/team" />
    <LedgerRow title="Team code" trail="DUG-4821" href="/settings/code" />
    <LedgerRow title="Notifications" href="/settings/notifications" />
  </LedgerList>
);
