import * as React from 'react';
import { LedgerList, LedgerRow, Avatar } from 'helmv3';

export const Schedule = () => (
  <LedgerList label="Upcoming events">
    <LedgerRow lead="Thu" title="Fall qualifier" meta="Pinehurst No. 2 · 8:10 tee time" href="/calendar/qualifier" />
    <LedgerRow lead="Sat" title="Short-game practice" meta="Practice green · 9:00 to 11:00" href="/calendar/practice" />
    <LedgerRow lead="Oct 14" title="Oak Hollow Invitational" meta="Round 1 · 36 holes" href="/calendar/invitational" />
  </LedgerList>
);

export const Roster = () => (
  <LedgerList label="Roster">
    <LedgerRow lead={<Avatar id="p1" name="Maya Okafor" />} title="Maya Okafor" meta="Junior · Handicap 2.4" trail="71.2" onClick={() => {}} />
    <LedgerRow lead={<Avatar id="p2" name="Dylan Brooks" />} title="Dylan Brooks" meta="Senior · Handicap 0.8" trail="70.4" onClick={() => {}} current />
    <LedgerRow lead={<Avatar id="p3" name="Sofia Nakamura" />} title="Sofia Nakamura" meta="Sophomore · Handicap 4.1" trail="73.6" onClick={() => {}} />
    <LedgerRow lead={<Avatar id="p4" name="Theo Marchetti" dim />} title="Theo Marchetti" meta="Freshman · Handicap 9.7" trail="78.9" onClick={() => {}} />
  </LedgerList>
);

export const Plain = () => (
  <LedgerList label="Last round">
    <LedgerRow title="Front nine" meta="Out · par 36" trail="35" />
    <LedgerRow title="Back nine" meta="In · par 36" trail="37" />
    <LedgerRow title="Total" meta="Par 72 · even par" trail="72" />
  </LedgerList>
);
