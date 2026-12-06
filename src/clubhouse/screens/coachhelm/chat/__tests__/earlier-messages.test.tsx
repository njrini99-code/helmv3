import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EarlierMessages } from '../EarlierMessages';

/** R8 (audit 2026-12-02): a long chat opens at its newest page; this key reads the page before it. */
const row = (id: string, role: 'user' | 'assistant', content: string, at: string) => ({ id, conversation_id: 'c1', role, content, tool_calls: null, tool_results: null, cost_usd: null, created_at: at, client_turn_id: null, status: 'complete', ui_parts: null });

let reply: () => Response;
beforeEach(() => {
  reply = () => new Response(JSON.stringify({ messages: [row('m1', 'user', 'First question', '2026-11-01T10:00:00Z'), row('m2', 'assistant', 'First answer', '2026-11-01T10:00:05Z')], has_more: false, next_before: null }), { status: 200 });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => reply());
});
afterEach(() => {
  vi.mocked(globalThis.fetch).mockRestore();
  cleanup();
});

describe('Earlier messages', () => {
  it('draws nothing when the chat starts with what is shown', () => {
    const { container } = render(<EarlierMessages conversationId="c1" before={null} onLoaded={() => true} />);
    expect(container.innerHTML).toBe('');
  });

  it('reads the page before the oldest shown, puts it above, and goes when there is no more', async () => {
    const onLoaded = vi.fn<(messages: Array<{ id: string; role: string }>) => boolean>(() => true);
    render(<EarlierMessages conversationId="c1" before="2026-11-02T09:00:00Z" onLoaded={onLoaded} />);
    await userEvent.click(screen.getByRole('button', { name: 'Earlier messages' }));
    await waitFor(() => expect(onLoaded).toHaveBeenCalledTimes(1));
    expect(String(vi.mocked(globalThis.fetch).mock.calls[0]![0])).toBe('/api/coachhelm/v3/chat/conversations/c1?limit=200&before=2026-11-02T09%3A00%3A00Z');
    expect(onLoaded.mock.calls[0]![0].map((m: { id: string; role: string }) => [m.id, m.role])).toEqual([['m1', 'user'], ['m2', 'assistant']]);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Earlier messages' })).toBeNull());
  });

  it('a page the thread refused (an answer was on its way) is not skipped: the key stays and reads the same page again', async () => {
    // Codex review of PR #2723: the page used to be dropped and the cursor moved past it, so the last page's key vanished unshown.
    const onLoaded = vi.fn<(messages: unknown[]) => boolean>().mockReturnValueOnce(false).mockReturnValue(true);
    render(<EarlierMessages conversationId="c1" before="2026-11-02T09:00:00Z" onLoaded={onLoaded} />);
    await userEvent.click(screen.getByRole('button', { name: 'Earlier messages' }));
    await waitFor(() => expect(onLoaded).toHaveBeenCalledTimes(1));
    const again = await screen.findByRole('button', { name: 'Earlier messages' });
    await userEvent.click(again);
    await waitFor(() => expect(onLoaded).toHaveBeenCalledTimes(2));
    const urls = vi.mocked(globalThis.fetch).mock.calls.map((c) => String(c[0]));
    expect(urls).toEqual([urls[0], urls[0]]);
    expect(urls[0]).toContain('before=2026-11-02T09%3A00%3A00Z');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Earlier messages' })).toBeNull());
  });

  it('a read that fails says so in its place, with Try again', async () => {
    reply = () => new Response('{"error":"Internal error"}', { status: 500 });
    const onLoaded = vi.fn();
    render(<EarlierMessages conversationId="c1" before="2026-11-02T09:00:00Z" onLoaded={onLoaded} />);
    await userEvent.click(screen.getByRole('button', { name: 'Earlier messages' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Earlier messages didn’t load.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(onLoaded).not.toHaveBeenCalled();
  });
});
