import { LazyMotion, domAnimation } from 'motion/react';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Layer 3 of the input-keyboards test method (2026-12-03): Messages' fields, rendered. The thread composer sends on a
// desk's Return and keeps a phone's Return as a new line; the poll composer's Return walks question, choices and the
// spare, and Cmd+Return sends; the phone's New message opens on a people search and writes a first message with Return
// as a new line.

vi.mock('@/clubhouse/lib/haptics', () => ({ haptic: vi.fn(), hapticScrub: vi.fn() }));
vi.mock('@/clubhouse/lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));

import '../../../__tests__/dialog-polyfill';
import { ToastProvider } from '../../../ui/Toast';
import { expectDeclaredKeyboards, expectKeyboard, onTouchKeyboard } from '../../../ui/__tests__/keyboard-fields';
import { NewMessage } from '../details/NewMessage';
import { PhoneNewMessage } from '../details/PhoneNewMessage';
import type { FirstMessage } from '../details/phone-types';
import type { ChConv } from '../model';
import { Composer, type ChMessagesApi } from '../MessagesView';
import { clearPollDrafts, PollButton, type ChPollsApi } from '../polls';

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  clearPollDrafts();
  cleanup();
});
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

const conv = (over: Partial<ChConv> = {}): ChConv => ({ id: 'c1', group: false, title: 'Ava Lindqvist', subtitle: '', memberIds: ['ava'], memberCount: 2, unread: 0, lastAt: null, lastSenderId: null, lastText: '', creatorId: null, ...over });

function threadApi(send: ChMessagesApi['send']): ChMessagesApi {
  return {
    redesign: true,
    viewer: { userId: 'coach', role: 'coach', name: 'Maya Reyes' },
    now: '2026-10-24T20:00:00.000Z',
    timeZone: 'America/New_York',
    clock: '12',
    directory: [{ userId: 'ava', name: 'Ava Lindqvist', role: 'player' }],
    msgs: [],
    reactions: new Map(),
    drafts: new Map(),
    onTyping: vi.fn(),
    send,
    sendFiles: vi.fn(async () => true),
    edit: vi.fn(async () => true),
    polls: { create: vi.fn() },
  } as unknown as ChMessagesApi;
}

function showComposer(api: ChMessagesApi, phone: boolean) {
  render(
    <ToastProvider>
      <div data-ch-ms-v2="">
        <Composer api={api} conv={conv()} phone={phone} />
      </div>
    </ToastProvider>,
  );
  return screen.getByRole('textbox', { name: 'Message Ava' }) as HTMLTextAreaElement;
}

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('the thread composer', () => {
  it('is a message keyboard: sentences, corrections, no autofill', () => {
    const field = showComposer(threadApi(vi.fn(async () => true)), false);
    expectDeclaredKeyboards(document.querySelector('.ch-ms-comp')!);
    expectKeyboard(field, { inputMode: 'text', autoComplete: 'off', autoCapitalize: 'sentences' });
    expect(field.hasAttribute('type')).toBe(false);
  });

  it('on a desk the key reads Send: Return sends once, Shift+Return is a new line', async () => {
    let answer!: (ok: boolean) => void;
    const send = vi.fn(() => new Promise<boolean>((r) => (answer = r)));
    const field = showComposer(threadApi(send as unknown as ChMessagesApi['send']), false);
    expect(field.getAttribute('enterkeyhint')).toBe('send');
    const u = user();
    await u.click(field);
    await u.keyboard('Bus at 6{Shift>}{Enter}{/Shift}Bring water');
    expect(field.value).toBe('Bus at 6\nBring water');
    expect(send).not.toHaveBeenCalled();
    await u.keyboard('{Enter}');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('Bus at 6\nBring water');
    // The field cleared on send, so a second Return has nothing to send.
    expect(field.value).toBe('');
    await u.keyboard('{Enter}');
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => answer(true));
  });

  it('on a phone the key reads return: Return is a new line and sends nothing', async () => {
    const send = vi.fn(async () => true);
    const field = showComposer(threadApi(send), true);
    expect(field.getAttribute('enterkeyhint')).toBe('enter');
    const u = user();
    await u.click(field);
    await u.keyboard('Line one{Enter}Line two');
    expect(field.value).toBe('Line one\nLine two');
    expect(send).not.toHaveBeenCalled();
  });
});

const group: ChConv = conv({ id: 'g1', group: true, title: 'Travel squad', memberIds: ['ana', 'ben'], memberCount: 3, creatorId: 'me' });

async function openPoll() {
  const send = vi.fn(async (..._args: unknown[]) => ({ ok: true as const }));
  const polls = { tally: () => null, vote: vi.fn(), pending: new Set<string>(), send } as unknown as ChPollsApi;
  const api = { polls, meId: 'me', timeZone: 'America/New_York', clock: '12', now: '2026-10-24T15:00:00.000Z', people: {} } as unknown as ChMessagesApi;
  const u = user();
  render(<PollButton api={api} conv={group} />);
  await u.click(screen.getByRole('button', { name: 'New poll' }));
  const dialog = await screen.findByRole('dialog', { name: 'New poll' });
  const question = within(dialog).getByLabelText('Question') as HTMLInputElement;
  const choices = () => within(dialog).getAllByRole('textbox', { name: /^Choice \d$/ }) as HTMLInputElement[];
  return { u, dialog, question, choices, send };
}

describe('the poll composer', () => {
  it('declares every keyboard: the question and each choice are text', async () => {
    const { dialog, question, choices } = await openPoll();
    expectDeclaredKeyboards(dialog.querySelector('form')!);
    expectKeyboard(question, { inputMode: 'text', autoCapitalize: 'sentences' });
    for (const c of choices()) expectKeyboard(c, { inputMode: 'text', autoCapitalize: 'sentences' });
  });

  it('Return in the question moves to choice 1, each filled choice moves on, and the empty spare at the end puts the keyboard away', async () => {
    const { u, question, choices, send } = await openPoll();
    await u.click(question);
    expect(question.getAttribute('enterkeyhint')).toBe('next');
    await u.keyboard('Which van?{Enter}');
    expect(document.activeElement).toBe(choices()[0]);
    expect(choices()[0]!.getAttribute('enterkeyhint')).toBe('next');
    await u.keyboard('Van A{Enter}');
    expect(document.activeElement).toBe(choices()[1]);
    await u.keyboard('Van B');
    // Filling the last row brings a spare, which is now the one that reads Done.
    expect(choices()).toHaveLength(3);
    expect(choices()[1]!.getAttribute('enterkeyhint')).toBe('next');
    expect(choices()[2]!.getAttribute('enterkeyhint')).toBe('done');
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(choices()[2]);
    await u.keyboard('{Enter}');
    expect(document.activeElement).not.toBe(choices()[2]);
    expect(choices()).not.toContain(document.activeElement);
    expect(send).not.toHaveBeenCalled();
  });

  it('an empty choice that is not the last still moves on: its key reads Next', async () => {
    const { u, choices } = await openPoll();
    await u.click(choices()[0]!);
    expect(choices()[0]!.getAttribute('enterkeyhint')).toBe('next');
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(choices()[1]);
  });

  it('the sixth choice, filled, reads Done and puts the keyboard away', async () => {
    const { u, choices } = await openPoll();
    for (let i = 0; i < 6; i++) await u.type(choices()[i]!, `Van ${i + 1}`);
    expect(choices()).toHaveLength(6);
    expect(choices()[5]!.getAttribute('enterkeyhint')).toBe('done');
    await u.keyboard('{Enter}');
    expect(choices()).not.toContain(document.activeElement);
  });

  it('Cmd+Return sends the poll once, from any field', async () => {
    const { u, question, choices, send } = await openPoll();
    await u.type(question, 'Which van?');
    await u.type(choices()[0]!, 'Van A');
    await u.type(choices()[1]!, 'Van B');
    expect(send).not.toHaveBeenCalled();
    await u.keyboard('{Meta>}{Enter}{/Meta}');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![1]).toMatchObject({ question: 'Which van?', options: ['Van A', 'Van B', ''] });
  });
});

describe('the phone’s New message', () => {
  function Host({ onFirstMessage }: { onFirstMessage: (f: FirstMessage | null) => void }) {
    const [draft, setDraft] = useState<FirstMessage>({ text: '', files: [] });
    const api = {
      viewer: { userId: 'coach', role: 'coach', name: 'Maya Reyes' },
      directory: [{ userId: 'ava', name: 'Ava Lindqvist', role: 'player', subtitle: 'Class of 2027' }],
      convs: [],
      prefill: null,
      teamName: 'Varsity Golf',
      startDirect: vi.fn(async () => true),
      createGroup: vi.fn(async () => true),
    } as unknown as ChMessagesApi;
    return (
      <LazyMotion features={domAnimation}>
        <PhoneNewMessage api={api} onCancel={() => {}} onAnnounce={() => {}} onFirstMessage={onFirstMessage} draft={draft} onDraft={setDraft} />
      </LazyMotion>
    );
  }

  it('with no one chosen yet, the search promises no Next: its key reads Search and Return puts the keyboard away', async () => {
    render(<Host onFirstMessage={vi.fn()} />);
    const search = screen.getByRole('searchbox', { name: 'Search people' });
    const u = user();
    await u.click(search);
    expect(search.getAttribute('enterkeyhint')).toBe('search');
    await u.keyboard('Ava{Enter}');
    expect(document.activeElement).not.toBe(search);
  });

  it('opens on a people search, and the first message keeps Return as a new line', async () => {
    const onFirstMessage = vi.fn();
    render(<Host onFirstMessage={onFirstMessage} />);
    const search = screen.getByRole('searchbox', { name: 'Search people' });
    expectKeyboard(search, { type: 'search', inputMode: 'search', autoComplete: 'off', autoCapitalize: 'none' });
    const u = user();
    await u.click(screen.getByRole('option', { name: /Ava Lindqvist/ }));
    expectDeclaredKeyboards(document.body);
    const field = screen.getByRole('textbox', { name: /^Message / }) as HTMLTextAreaElement;
    expectKeyboard(field, { inputMode: 'text', enterKeyHint: 'enter', autoCapitalize: 'sentences' });
    // With someone chosen, the search's Next goes to the message.
    expect(search.getAttribute('enterkeyhint')).toBe('next');
    await u.click(search);
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(field);
    await u.keyboard('Line one{Enter}Line two');
    expect(field.value).toBe('Line one\nLine two');
    expect(onFirstMessage).not.toHaveBeenCalled();
  });
});

describe('the desk’s New announcement', () => {
  it('Return in the title moves to the message, whose Return is a new line and sends nothing', async () => {
    const createAnnouncement = vi.fn(async () => true);
    const api = {
      viewer: { userId: 'coach', role: 'coach', name: 'Maya Reyes' },
      directory: [{ userId: 'ava', name: 'Ava Lindqvist', role: 'player' }],
      convs: [],
      prefill: null,
      teamName: 'Varsity Golf',
      createAnnouncement,
      startDirect: vi.fn(async () => true),
      createGroup: vi.fn(async () => true),
    } as unknown as ChMessagesApi;
    render(
      <ToastProvider>
        <NewMessage api={api} open onClose={() => {}} initialMode="announce" />
      </ToastProvider>,
    );
    const dialog = screen.getByRole('dialog', { name: 'New announcement' });
    expectDeclaredKeyboards(dialog);
    const title = within(dialog).getByRole('textbox', { name: 'Title' }) as HTMLInputElement;
    const body = within(dialog).getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement;
    expectKeyboard(title, { type: 'text', inputMode: 'text', autoCapitalize: 'sentences' });
    expectKeyboard(body, { inputMode: 'text', enterKeyHint: 'enter', autoCapitalize: 'sentences' });
    const u = user();
    await u.click(title);
    expect(title.getAttribute('enterkeyhint')).toBe('next');
    await u.keyboard('Bus time moved{Enter}');
    expect(document.activeElement).toBe(body);
    await u.keyboard('Leave at 6{Enter}Bring water');
    expect(body.value).toBe('Leave at 6\nBring water');
    expect(createAnnouncement).not.toHaveBeenCalled();
  });
});
