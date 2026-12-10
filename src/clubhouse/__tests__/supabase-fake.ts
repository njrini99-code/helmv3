/**
 * A table-level fake of the Supabase server client for loader tests. Each
 * table answers with one `{ data, error, count }`, whatever the query chain;
 * a function answer sees the filters, for tables read more than one way.
 * An RPC answers from `rpc:<name>` (the function answer sees `[['args', [args]]]`);
 * one with no answer is "function not found" (PGRST202), as PostgREST says. The one exception is `golf_player_profiles`
 * (teammates' display columns, security review S4): unless a test answers it, it returns the `player` objects that the
 * `golf_qualifier_entries` and `golf_team_members` answers carry, as the join those rows used to embed.
 *
 *   const tables = vi.hoisted(() => ({ current: {} as ChFakeTables }));
 *   vi.mock('@/lib/supabase/server', async () => (await import('./supabase-fake')).fakeServer(tables));
 */
export type ChFakeAnswer = { data?: unknown; error?: unknown; count?: number | null };
export type ChFakeTables = Record<string, ChFakeAnswer | ((filters: Array<[string, unknown[]]>) => ChFakeAnswer)>;

/**
 * A test that is about the ORDER of reads (which have started before any answers) sets `gate`: it is called when a read is
 * sent (`started`, with the table) and the read answers only once the promise it returns settles. Left unset, every read
 * answers at once, as before.
 */
export type ChFakeHandle = { current: ChFakeTables; gate?: (table: string) => Promise<void> | void };

function query(table: string, tables: ChFakeHandle) {
  const filters: Array<[string, unknown[]]> = [];
  const answer = () => {
    const a = tables.current[table];
    const res = typeof a === 'function' ? a(filters) : a;
    return { data: null, error: null, count: null, ...res };
  };
  const send = () => (tables.gate ? Promise.resolve(tables.gate(table)).then(answer) : Promise.resolve(answer()));
  const chain: object = new Proxy(
    {},
    {
      get(_, key: string) {
        if (key === 'then') return (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => send().then(ok, bad);
        if (key === 'maybeSingle' || key === 'single') return () => send();
        return (...args: unknown[]) => {
          filters.push([key, args]);
          return chain;
        };
      },
    },
  );
  return chain;
}

/** The players the entries and roster answers embed: what `golf_player_profiles` would return for them. */
function embeddedPlayers(tables: ChFakeHandle): unknown[] {
  const seen = new Map<string, unknown>();
  for (const table of ['golf_qualifier_entries', 'golf_team_members']) {
    const a = tables.current[table];
    if (!a || typeof a === 'function' || !Array.isArray(a.data)) continue;
    for (const row of a.data as Array<{ player?: { id?: string } | null }>) {
      if (row.player?.id) seen.set(row.player.id, row.player);
    }
  }
  return [...seen.values()];
}

function rpc(name: string, args: unknown, tables: ChFakeHandle) {
  const a = tables.current[`rpc:${name}`];
  if (!a && name === 'golf_player_profiles') return paged(Promise.resolve({ data: embeddedPlayers(tables), error: null }));
  if (!a) return paged(Promise.resolve({ data: null, error: { code: 'PGRST202', message: `Could not find the function public.${name}` } }));
  const res = typeof a === 'function' ? a([['args', [args]]]) : a;
  return paged(Promise.resolve({ data: null, error: null, ...res }));
}

/** A set-returning RPC can be ordered and paged as PostgREST allows (`.order().range()`); the answer is the whole set, one page. */
function paged<T>(answer: Promise<T>): Promise<T> & { order: () => Promise<T>; range: () => Promise<T> } {
  const out = answer as Promise<T> & { order: () => Promise<T>; range: () => Promise<T> };
  out.order = () => out;
  out.range = () => out;
  return out;
}

/** No one is signed in: a read that needs the session user (the correction chips) finds none and draws nothing. */
const signedOut = { getUser: async () => ({ data: { user: null }, error: null }) };

export function fakeServer(tables: ChFakeHandle) {
  return { createClient: async () => ({ auth: signedOut, from: (table: string) => query(table, tables), rpc: (name: string, args: unknown) => rpc(name, args, tables) }) };
}
