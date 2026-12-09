import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BridgeGraph } from '../graph';
import { actionIndex, resolveSignal } from '../resolve';
import { signal } from './fixtures';

/**
 * Bridge, 8 Dec 2026: the Classes page's import sent a code the Bridge marks reserved, three times on the live build. `useAction`
 * sends one of a few codes when an action ends (the shell's saved and failed, its own failure code, offline, busy), and the Bridge
 * names the action's OWN outcome row for the generic saved and failed ones, so an action whose map lists a reserved row for
 * `success` or `failure` fires a reserved code every time it lands or fails. This reads the real graph and holds every action
 * of the pages that have been built to that: no ending of an action resolves to a reserved row.
 */
const real = JSON.parse(readFileSync(join(process.cwd(), 'docs/clubhouse/generated/bridge-graph.json'), 'utf8')) as BridgeGraph;

describe('an action that ends never fires a reserved code', () => {
  const index = actionIndex(real);

  it('Classes: every ending of every action, as useAction sends it, resolves to an implemented row', () => {
    const fired: string[] = [];
    for (const [actionId, action] of Object.entries(real.actions)) {
      if (action.page !== 'P012') continue;
      const names = (action as { useActionNames?: string[] }).useActionNames ?? [];
      for (const act of names) {
        for (const [outcome, code] of [['success', 'CH-1702'], ['failure', 'CH-1703'], ['offline', 'CH-1903'], ['busy', 'CH-1991'], ['stopped-waiting', 'CH-1991']] as const) {
          const r = resolveSignal(signal({ page: 'P012', role: 'player', kind: 'action', act, outcome, code }), real, index);
          if (r.drift.includes('reserved-fired')) fired.push(`${actionId} (${act}) ${outcome}: ${code} -> ${r.bridgeId}`);
        }
      }
    }
    expect(fired).toEqual([]);
  });

  it('the check can fail: the import’s success row, when reserved, is what the Bridge flagged', () => {
    const reserved = structuredClone(real);
    reserved.ids[120902] = { ...reserved.ids[120902]!, status: 'reserved' };
    const r = resolveSignal(signal({ page: 'P012', role: 'player', kind: 'action', act: 'classes.import', outcome: 'success', code: 'CH-1702' }), reserved, actionIndex(reserved));
    expect(r.bridgeId).toBe(120902);
    expect(r.drift).toContain('reserved-fired');
  });

  it('Classes: the failure codes the page sends itself are implemented rows', () => {
    for (const code of ['CH-12001', 'CH-12002', 'CH-12003', 'CH-12004', 'CH-12005', 'CH-12006']) {
      const id = real.chIndex[code];
      expect(id, code).toBeTruthy();
      expect(real.ids[id!]!.status, code).toBe('implemented');
    }
  });
});
