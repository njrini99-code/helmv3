import * as React from 'react';
import { Field } from 'helmv3';

const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 20, minWidth: 320 };

function Text({ initial, ...props }: { initial: string; label: string; help?: React.ReactNode; error?: string; optional?: boolean; max?: number; showCount?: boolean; multiline?: boolean }) {
  const [v, setV] = React.useState(initial);
  return (
    <Field label={props.label} help={props.help} error={props.error} optional={props.optional} count={props.showCount ? v.length : undefined} max={props.max}>
      {(control) =>
        props.multiline ? (
          <textarea {...control} className="ch-textarea" rows={3} value={v} onChange={(e) => setV(e.target.value)} />
        ) : (
          <input {...control} className="ch-input" value={v} onChange={(e) => setV(e.target.value)} />
        )
      }
    </Field>
  );
}

export const WithHelp = () => (
  <div style={col}>
    <Text label="Event name" initial="Pinehurst qualifier" help="Players see this on their calendar." />
  </div>
);

export const Invalid = () => (
  <div style={col}>
    <Text label="Event name" initial="" error="Enter an event name before continuing." />
  </div>
);

export const OptionalWithCount = () => (
  <div style={col}>
    <Text label="Note to the team" optional multiline showCount max={200} initial="Bring rain gear. Tee times post Thursday night." help="Sent with the lineup." />
  </div>
);
