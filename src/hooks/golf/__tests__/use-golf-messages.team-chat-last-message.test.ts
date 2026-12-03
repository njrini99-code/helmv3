/**
 * CH-7219: a group chat the rail reads itself (the inbox RPC left it out) gets its latest message from a single-row read.
 * When that read fails the last message is unknown, not absent: the row carries `last_message_failed`, so the inbox never
 * says "No messages yet" over a chat that has messages, and the failure is logged. A chat with truly no messages carries
 * no such flag.
 */
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { logError } from '@/lib/error-logging';

vi.mock('@/lib/error-logging', () => ({ logError: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('@/app/golf/actions/messages', () => ({
  sendGolfMessage: vi.fn(),
  markGolfMessagesAsRead: vi.fn(),
  updateGolfMessage: vi.fn(),
  deleteGolfMessage: vi.fn(),
  getGolfActiveTeamConversationIds: vi.fn(async () => null),
  getGolfConversationParticipantIdentities: vi.fn(async () => ({})),
}));

/**
 * The inbox RPC answers nothing; the first participants read answers with `rows`; the latest-message read of
 * `golf_messages` answers `lastMessage`; every other read answers empty.
 */
function makeSupabase(rows: unknown[], lastMessage: { data: unknown; error: unknown }) {
  let first = true;
  const chainFor = (table: string) => {
    const participants = table === 'golf_conversation_participants' && first;
    if (participants) first = false;
    let latest = false;
    const result = () => {
      if (participants) return { data: rows, error: null };
      if (table === 'golf_messages') return latest ? lastMessage : { data: null, error: null, count: 0 };
      return { data: [], error: null };
    };
    const handler: ProxyHandler<Record<string, unknown>> = {
      get(_t, prop) {
        if (prop === 'then') {
          return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject);
        }
        return (...args: unknown[]) => {
          if (prop === 'select' && args[0] === 'content, created_at, sender_id') latest = true;
          return proxy;
        };
      },
    };
    const proxy = new Proxy({}, handler);
    return proxy;
  };
  return {
    rpc: vi.fn(async () => ({ data: [], error: null })),
    from: vi.fn((table: string) => chainFor(table)),
  };
}

const chat = (id: string) => ({
  hidden_at: null,
  conversation: { id, created_at: '2026-10-20T10:00:00Z', updated_at: '2026-10-20T10:00:00Z', is_team_chat: true, is_team_channel: false, title: `Chat ${id}`, created_by: 'coach-1' },
});

beforeEach(() => {
  vi.mocked(logError).mockClear();
});

describe('loadGolfConversationRail — a group chat whose latest message did not load (CH-7219)', () => {
  it('carries the failure on the row instead of an empty last message, and logs it', async () => {
    const { loadGolfConversationRail } = await import('@/hooks/golf/use-golf-messages');
    const supabase = makeSupabase([chat('quals')], { data: null, error: { message: 'boom', code: '500' } });
    const res = await loadGolfConversationRail(supabase as never, 'user-1');
    expect(res.ok).toBe(true);
    const row = res.ok ? res.rows.find((r) => r.id === 'quals') : undefined;
    expect(row).toBeDefined();
    expect(row!.last_message).toBeNull();
    expect(row!.last_message_failed).toBe(true);
    expect(vi.mocked(logError)).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'fetch-team-chat-last-message' }), 'medium');
  });

  it('a chat with truly no messages has no last message and no failure flag', async () => {
    const { loadGolfConversationRail } = await import('@/hooks/golf/use-golf-messages');
    const supabase = makeSupabase([chat('quiet')], { data: null, error: null });
    const res = await loadGolfConversationRail(supabase as never, 'user-1');
    expect(res.ok).toBe(true);
    const row = res.ok ? res.rows.find((r) => r.id === 'quiet') : undefined;
    expect(row).toBeDefined();
    expect(row!.last_message).toBeNull();
    expect(row!.last_message_failed).toBeUndefined();
    expect(vi.mocked(logError)).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'fetch-team-chat-last-message' }), 'medium');
  });

  it('a chat whose latest message loaded shows it', async () => {
    const { loadGolfConversationRail } = await import('@/hooks/golf/use-golf-messages');
    const supabase = makeSupabase([chat('talked')], { data: { content: 'Bus at 6', created_at: '2026-10-21T10:00:00Z', sender_id: 'coach-1' }, error: null });
    const res = await loadGolfConversationRail(supabase as never, 'user-1');
    const row = res.ok ? res.rows.find((r) => r.id === 'talked') : undefined;
    expect(row!.last_message).toEqual({ content: 'Bus at 6', created_at: '2026-10-21T10:00:00Z', sender_id: 'coach-1' });
    expect(row!.last_message_failed).toBeUndefined();
  });
});
