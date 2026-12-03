import { act, render } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThreadScroller } from '../ThreadScroller';
import { arrivalToAnnounce, nextSeen } from '../use-arrival-announcement';
import type { ChMessagesApi } from '../../api/types';
import type { ChConv, ChMsg, ChThreadItem } from '../../model';

/**
 * Bug (Messages tab scout, 2026-12-03): the whole scroller was `aria-live`, so a screen reader could read the thread aloud
 * as it loaded in place of the skeleton. Now the scroller is not live, and a polite log says only a message someone else
 * sends while the thread is open, once.
 */
const msg = (id: string, over: Partial<ChMsg> = {}): ChMsg => ({
  id, senderId: 'eli', text: `text ${id}`, at: '2026-12-03T12:00:00Z', mine: false, seen: false, failed: null, edited: false,
  deleted: false, hasAttachments: false, ...over,
});
const conv = { id: 'c1', group: true, title: 'Varsity team', memberIds: ['eli'] } as unknown as ChConv;
const other = { id: 'c2', group: true, title: 'Juniors', memberIds: ['eli'] } as unknown as ChConv;

function apiOf(msgs: ChMsg[], loading = false): ChMessagesApi {
  return {
    msgs, msgsLoading: loading, msgsError: false, msgsStale: false, typing: false, refetchMsgs: () => {},
    directory: [{ userId: 'eli', name: 'Eli Brandt', role: 'player' }], members: [], timeZone: 'UTC', clock: '12h',
    viewer: { userId: 'me', role: 'coach', name: 'Coach' },
  } as unknown as ChMessagesApi;
}

function Harness({ api, c = conv }: { api: ChMessagesApi; c?: ChConv }) {
  const items: ChThreadItem[] = api.msgs.map((m) => ({ kind: 'msg', key: m.id, m }) as unknown as ChThreadItem);
  return (
    <ThreadScroller
      api={api}
      conv={c}
      scroller={createRef<HTMLDivElement>()}
      className="ch-ms-thread"
      items={items}
      onStarter={() => {}}
      renderBubble={(it) => <div key={it.key}>{(it as unknown as { m: ChMsg }).m.text}</div>}
      renderTyping={() => null}
    />
  );
}

const status = (root: HTMLElement) => root.querySelector('.ch-sr-only[role="log"]') as HTMLElement;

beforeEach(() => {
  HTMLElement.prototype.animate = (() => ({ cancel: () => {}, finish: () => {}, pause: () => {}, play: () => {}, finished: Promise.resolve(), onfinish: null })) as never;
  HTMLElement.prototype.getAnimations = (() => []) as never;
});

describe('the open thread announces arrivals, not the thread', () => {
  it('the scroller is not a live region; the log (implicitly polite) is there from the start, empty', () => {
    const { container } = render(<Harness api={apiOf([], true)} />);
    const scroller = container.querySelector('.ch-ms-thread') as HTMLElement;
    expect(scroller.hasAttribute('aria-live')).toBe(false);
    expect(scroller.getAttribute('role')).toBeNull();
    expect(status(container)).not.toBeNull();
    // Polite by its role: nothing makes it assertive, and it is the only live region in the thread.
    expect(status(container).hasAttribute('aria-live')).toBe(false);
    expect(container.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"]')).toHaveLength(1);
    expect(status(container).textContent).toBe('');
    // use-thread-anchor observes the scroller's first child: it stays the list.
    expect(scroller.firstElementChild?.className).toContain('ch-ms-msgs');
  });

  it('opening a thread (skeleton, then the messages) announces nothing', () => {
    const { container, rerender } = render(<Harness api={apiOf([], true)} />);
    rerender(<Harness api={apiOf([msg('1'), msg('2'), msg('3')])} />);
    expect(container.textContent).toContain('text 3');
    expect(status(container).textContent).toBe('');
  });

  it('a new incoming message is announced once, with who sent it', () => {
    const first = [msg('1'), msg('2')];
    const { container, rerender } = render(<Harness api={apiOf(first)} />);
    const next = [...first, msg('3', { text: 'Bus at 6' })];
    act(() => rerender(<Harness api={apiOf(next)} />));
    expect(status(container).textContent).toBe('Eli Brandt: Bus at 6');
    const spoken = status(container).firstElementChild;
    // The same list again (a re-render, a refetch with the same rows) says nothing new: the node is not replaced.
    act(() => rerender(<Harness api={apiOf([...next])} />));
    expect(status(container).firstElementChild).toBe(spoken);
    expect(status(container).textContent).toBe('Eli Brandt: Bus at 6');
  });

  it('your own send, older history loading above, and a conversation switch announce nothing', () => {
    const first = [msg('1'), msg('2')];
    const { container, rerender } = render(<Harness api={apiOf(first)} />);
    act(() => rerender(<Harness api={apiOf([...first, msg('mine', { mine: true })])} />));
    expect(status(container).textContent).toBe('');
    act(() => rerender(<Harness api={apiOf([msg('0'), ...first, msg('mine', { mine: true })])} />));
    expect(status(container).textContent).toBe('');
    // Another conversation: its rows replace the list, none of them news.
    act(() => rerender(<Harness c={other} api={apiOf([msg('a'), msg('b')])} />));
    expect(status(container).textContent).toBe('');
  });
});

describe('arrivalToAnnounce', () => {
  it('needs a settled first load, the same conversation, and the old last row still in the list', () => {
    const list = [msg('1'), msg('2')];
    const loading = nextSeen(null, 'c1', list, true);
    expect(arrivalToAnnounce(loading, 'c1', [...list, msg('3')], false)).toBeNull();
    const seen = nextSeen(null, 'c1', list, false);
    expect(arrivalToAnnounce(seen, 'c1', [...list, msg('3')], false)?.id).toBe('3');
    expect(arrivalToAnnounce(seen, 'c2', [...list, msg('3')], false)).toBeNull();
    expect(arrivalToAnnounce(seen, 'c1', [msg('x'), msg('y')], false)).toBeNull();
    expect(arrivalToAnnounce(seen, 'c1', [...list, msg('3', { deleted: true })], false)).toBeNull();
  });

  it('an empty conversation announces its first message, not a backlog that loads', () => {
    const empty = nextSeen(null, 'c1', [], false);
    expect(arrivalToAnnounce(empty, 'c1', [msg('1')], false)?.id).toBe('1');
    expect(arrivalToAnnounce(empty, 'c1', [msg('1'), msg('2')], false)).toBeNull();
  });
});
