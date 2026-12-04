/**
 * Enter holes' draft (KB-3, owner pick 3 Dec 2026), pure: what the grid keeps on this device while the coach types, and
 * what of it can be offered back when Enter holes opens again. A draft is kept with the saved holes each typed-over row
 * had, so a row whose card changed since (another coach saved it, a player submitted the round) is set aside rather than
 * typed over a card it never saw. No React.
 */
import type { gridFor, ChGridEdits } from './import/grid';

type GridResult = ReturnType<typeof gridFor>;

export interface ChHoleDraft {
  /** The typed cells, by round number, as Enter holes holds them. */
  edits: Record<number, ChGridEdits>;
  /** What each typed-in row had saved when the draft was kept: round number, then player, then the saved holes. */
  over: Record<number, Record<string, Array<number | null>>>;
}

/** The player a cell key belongs to (`cellKey`: "<player>:<hole>"). */
const playerOf = (key: string) => key.slice(0, key.lastIndexOf(':'));

/** The players with a typed cell in a round's edits. */
function typedPlayers(edits: ChGridEdits | undefined): Set<string> {
  return new Set(Object.keys(edits ?? {}).map(playerOf));
}

/** The draft for these edits: the edits, and the saved holes of every row typed in. Null when nothing is typed. */
export function holeDraftOf(edits: Record<number, ChGridEdits>, grids: ReadonlyMap<number, GridResult>): ChHoleDraft | null {
  const out: ChHoleDraft = { edits: {}, over: {} };
  for (const [n, typed] of Object.entries(edits)) {
    const round = Number(n);
    if (!Object.keys(typed).length) continue;
    out.edits[round] = typed;
    const g = grids.get(round);
    const over: Record<string, Array<number | null>> = {};
    for (const id of typedPlayers(typed)) {
      const row = g?.ok ? g.grid.rows.find((r) => r.playerId === id) : undefined;
      if (row) over[id] = row.saved;
    }
    out.over[round] = over;
  }
  return Object.keys(out.edits).length ? out : null;
}

/**
 * What of a kept draft can be offered back on the grid as it is now. A row is set aside when its round or row is gone,
 * the round was submitted since, or its saved holes are not what they were when the draft was kept. Counts are players
 * (a player typed in two rounds counts once in each count that applies).
 */
export function reconcileHoleDraft(draft: ChHoleDraft, grids: ReadonlyMap<number, GridResult>): { edits: Record<number, ChGridEdits>; players: number; setAside: number } {
  const edits: Record<number, Record<string, string>> = {};
  const kept = new Set<string>();
  const dropped = new Set<string>();
  for (const [n, typed] of Object.entries(draft.edits ?? {})) {
    const round = Number(n);
    const g = grids.get(round);
    for (const id of typedPlayers(typed)) {
      const row = g?.ok ? g.grid.rows.find((r) => r.playerId === id) : undefined;
      const was = draft.over?.[round]?.[id];
      const same = !!row && !row.locked && !!was && was.length === row.saved.length && was.every((v, i) => v === row.saved[i]);
      if (!same) {
        dropped.add(id);
        continue;
      }
      kept.add(id);
      for (const [key, value] of Object.entries(typed)) if (playerOf(key) === id) (edits[round] ??= {})[key] = value;
    }
  }
  return { edits, players: kept.size, setAside: dropped.size };
}
