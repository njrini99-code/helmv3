import * as React from 'react';
import { DownloadIcon, Icon, LayoutGridIcon, ListIcon, PanelLeftCloseIcon, Tooltip } from 'helmv3';

const noop = () => {};

/**
 * A tooltip opens on a resting mouse or on keyboard focus, never statically. For the preview, this moves keyboard
 * focus onto the stage's control marked `data-tip-open` once it mounts, which opens its tip as a Tab press would.
 */
function OpenTip({ children }: { children: React.ReactNode }) {
  const stage = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = stage.current?.querySelector<HTMLElement>('[data-tip-open]');
    el?.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
  }, []);
  return (
    <div ref={stage} style={{ minHeight: 140, padding: 16, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      {children}
    </div>
  );
}

/** An icon key's tip is its accessible name: left out, `label` falls back to the control's own aria-label. */
export const IconKey = () => (
  <OpenTip>
    <Tooltip>
      <button type="button" className="ch-btn ch-btn--secondary ch-iconbtn" aria-label="Export roster" data-tip-open onClick={noop}>
        <Icon icon={DownloadIcon} size={16} />
      </button>
    </Tooltip>
  </OpenTip>
);

/** With `shortcut` the keys are drawn as caps after the name; `ariaKeys` says the same to assistive tech. */
export const WithShortcut = () => (
  <OpenTip>
    <Tooltip label="Collapse sidebar" shortcut={['⌘', '\\']} ariaKeys="Meta+Backslash Control+Backslash">
      <button type="button" className="ch-btn ch-btn--ghost ch-iconbtn" aria-label="Collapse sidebar" data-tip-open onClick={noop}>
        <Icon icon={PanelLeftCloseIcon} size={16} />
      </button>
    </Tooltip>
  </OpenTip>
);

/** A pair of view keys, each with its own tip; the selected one is pressed. */
export const ViewToggle = () => (
  <OpenTip>
    <div role="group" aria-label="Layout" style={{ display: 'flex', gap: 4 }}>
      <Tooltip>
        <button type="button" className="ch-btn ch-btn--secondary ch-iconbtn" aria-label="Team view" aria-pressed="true" onClick={noop}>
          <Icon icon={LayoutGridIcon} size={15} />
        </button>
      </Tooltip>
      <Tooltip>
        <button type="button" className="ch-btn ch-btn--ghost ch-iconbtn" aria-label="List view" aria-pressed="false" data-tip-open onClick={noop}>
          <Icon icon={ListIcon} size={15} />
        </button>
      </Tooltip>
    </div>
  </OpenTip>
);

/** On a value that needs a word of explanation (the roster's form column before a player has three rounds). */
export const ExplainsAValue = () => (
  <OpenTip>
    <span style={{ font: 'var(--ch-type-body)', color: 'var(--ch-text-secondary)' }}>
      Theo Marchetti · form{' '}
      <Tooltip>
        <span className="ch-num" role="img" tabIndex={0} aria-label="Needs 3 rounds" data-tip-open style={{ padding: '0 4px', borderRadius: 4 }}>
          —
        </span>
      </Tooltip>
    </span>
  </OpenTip>
);
