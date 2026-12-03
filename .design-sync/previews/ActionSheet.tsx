import * as React from 'react';
import { ActionSheet } from 'helmv3';

const noop = () => {};

/** What a FormSheet asks when it is closed with unsaved edits. Focus starts on the cancel choice. */
export const DiscardChanges = () => (
  <ActionSheet
    open
    onClose={noop}
    title="Discard your changes?"
    message="What you changed hasn’t been saved."
    cancelLabel="Keep editing"
    actions={[{ label: 'Discard changes', onClick: noop }]}
  />
);

/** A player leaving the team from Settings: the destructive choice is always the red one. */
export const LeaveTeam = () => (
  <ActionSheet
    open
    onClose={noop}
    title="Leave Demo University Golf?"
    message="You come off the roster right away. To come back, you’ll need the team code or an invite link from your coach."
    actions={[{ label: 'Leave team', onClick: noop }]}
  />
);

/** Title only: the question says everything (the practice builder moving a session on the calendar). */
export const TitleOnly = () => (
  <ActionSheet
    open
    onClose={noop}
    title="Also move Thursday practice to 3:30 PM on the calendar?"
    actions={[{ label: 'Move practice', onClick: noop }]}
  />
);

/** While `busy` the choice is running: nothing in the sheet answers and nothing closes it. */
export const Busy = () => (
  <ActionSheet
    open
    onClose={noop}
    title="Delete the Oak Hollow Invitational?"
    message="It comes off the calendar for every player. Rounds already posted stay in their history."
    actions={[{ label: 'Deleting…', onClick: noop }]}
    busy
    warn={false}
  />
);
