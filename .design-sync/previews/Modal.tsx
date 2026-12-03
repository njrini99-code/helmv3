import * as React from 'react';
import { Button, CalendarDaysIcon, Modal, Trash2Icon } from 'helmv3';

const noop = () => {};
const field: React.CSSProperties = { display: 'grid', gap: 6, fontWeight: 600 };

export const Dialog = () => (
  <Modal
    open
    onClose={noop}
    icon={CalendarDaysIcon}
    title="Schedule Pinehurst qualifier"
    description="Players get a notification as soon as you save."
    footer={
      <>
        <Button onClick={noop}>Cancel</Button>
        <Button variant="primary" onClick={noop}>Save event</Button>
      </>
    }
  >
    <label style={field}>
      Event name
      <input className="ch-input" defaultValue="Pinehurst qualifier" />
    </label>
    <label style={field}>
      Tee time
      <input className="ch-input" defaultValue="Thursday, 8:30 AM" />
    </label>
  </Modal>
);

export const Confirmation = () => (
  <Modal
    open
    onClose={noop}
    role="alertdialog"
    icon={Trash2Icon}
    title="Remove Maya Okafor from the roster?"
    description="Her rounds and stats stay in the team history. She can be invited back at any time."
    footer={
      <>
        <Button onClick={noop}>Keep on roster</Button>
        <Button variant="danger" onClick={noop}>Remove player</Button>
      </>
    }
  />
);
