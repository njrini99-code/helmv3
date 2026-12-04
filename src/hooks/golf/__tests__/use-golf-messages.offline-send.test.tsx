import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CONVERSATION = 'offline-conversation';
const mock = vi.hoisted(() => ({
  send: vi.fn(),
  attachmentSend: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  getUser: vi.fn(),
  rows: [] as Record<string, unknown>[],
  projections: [] as string[],
  inserted: null as null | ((payload: { new: Record<string, unknown> }) => void),
}));

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({
  auth: { getUser: mock.getUser },
  storage: { from: () => ({ remove: mock.remove }) },
  rpc: async () => ({ data: [], error: null }),
  from: (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of ['eq', 'in', 'neq', 'not', 'gt', 'is', 'order', 'limit', 'range', 'single', 'maybeSingle']) chain[method] = () => chain;
    chain.select = (fields: string) => { if (table === 'golf_messages') mock.projections.push(fields); return chain; };
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: table === 'golf_messages' ? [...mock.rows] : [], error: null }).then(resolve);
    return chain;
  },
  channel: () => {
    const channel = {
      on: (_kind: string, filter: { table?: string; event?: string }, callback: typeof mock.inserted) => {
        if (filter.table === 'golf_messages' && filter.event === 'INSERT') mock.inserted = callback;
        return channel;
      },
      subscribe: () => channel,
      send: vi.fn(),
    };
    return channel;
  },
  removeChannel: vi.fn(),
}) }));
vi.mock('@/app/golf/actions/messages', () => ({
  getGolfActiveTeamConversationIds: async () => null,
  getGolfConversationParticipantIdentities: async () => ({ participants: [] }),
  markGolfMessagesAsRead: async () => ({ success: true }),
  sendGolfMessage: mock.send,
  sendGolfMessageWithAttachments: mock.attachmentSend,
  updateGolfMessage: vi.fn(), deleteGolfMessage: vi.fn(),
}));
vi.mock('@/lib/observability/supabase/realtime', () => ({ observeRealtimeChannel: (channel: unknown) => channel }));
vi.mock('@/lib/error-logging', () => ({ logError: vi.fn() }));
vi.mock('@/lib/storage/attachments', () => ({ uploadAttachment: mock.upload, STORAGE_BUCKET: 'golf-attachments' }));

import { OFFLINE_SEND_ERROR, useGolfMessages } from '../use-golf-messages';
import { __resetCachedResourcesForTests } from '@/lib/golf/client-resource-cache';

beforeEach(() => {
  __resetCachedResourcesForTests();
  window.sessionStorage.clear();
  mock.getUser.mockReset().mockResolvedValue({ data: { user: { id: 'viewer' } }, error: null });
  mock.rows = [];
  mock.projections = [];
  mock.inserted = null;
  mock.send.mockReset().mockResolvedValue({ success: true });
  mock.attachmentSend.mockReset().mockResolvedValue({ success: true });
  mock.upload.mockReset();
  mock.remove.mockReset().mockResolvedValue({ error: null });
});

async function loadedHook() {
  const hook = renderHook(() => useGolfMessages(CONVERSATION, 'viewer', { deferMarkRead: true }));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
afterEach(() => setOnline(true));

/**
 * Bug (tab scout, 2026-12-03): an offline text send went to the wire, failed as a transport error and was marked
 * 'unknown' ("Couldn't confirm it sent") over a CH-7005 toast. Offline nothing leaves the device, so the outcome is known.
 */
describe('an offline send', () => {
  it('keeps the text in the thread as Not delivered (refused), with no request and no transport retry', async () => {
    const { result } = await loadedHook();
    setOnline(false);
    let thrown: unknown;
    await act(async () => { thrown = await result.current.sendMessage('Bus at 6').catch((error: unknown) => error); });
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe(OFFLINE_SEND_ERROR);
    expect(mock.send).not.toHaveBeenCalled();
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]).toMatchObject({ content: 'Bus at 6', sendFailed: true, sendOutcome: 'refused' });
  });

  it('Try again once back online sends the same row, with its id', async () => {
    const { result } = await loadedHook();
    setOnline(false);
    await act(async () => { await result.current.sendMessage('Bus at 6').catch(() => undefined); });
    const row = result.current.messages[0]!;
    setOnline(true);
    await act(async () => { expect(await result.current.retryMessage(row.id)).toBe(true); });
    expect(mock.send).toHaveBeenCalledTimes(1);
    expect(mock.send).toHaveBeenLastCalledWith(CONVERSATION, 'Bus at 6', row.id);
    expect(result.current.messages[0]).toMatchObject({ id: row.id, sendFailed: false });
  });

  it('online, a send still goes out as before', async () => {
    const { result } = await loadedHook();
    await act(async () => { expect(await result.current.sendMessage('Bus at 6')).toBe(true); });
    expect(mock.send).toHaveBeenCalledTimes(1);
    expect(result.current.messages[0]).toMatchObject({ content: 'Bus at 6' });
    expect(result.current.messages[0]?.sendFailed).toBeFalsy();
  });
});
