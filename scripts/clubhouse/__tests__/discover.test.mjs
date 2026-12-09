import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SETS, SETS, SHADCN, labName, parseArgs, registriesFor } from '../discover.mjs';

test('default sets are app and motion, deduplicated', () => {
  assert.deepEqual(DEFAULT_SETS, ['app', 'motion']);
  const regs = registriesFor();
  assert.equal(new Set(regs).size, regs.length);
  assert.ok(regs.includes('@coss') && regs.includes('@eased'));
  assert.ok(!regs.includes('@aceternity'), 'brand registries are opt-in');
});

test('all covers every set once, and unknown sets are refused', () => {
  const all = registriesFor('all');
  for (const reg of Object.values(SETS).flat()) assert.ok(all.includes(reg));
  assert.equal(new Set(all).size, all.length);
  assert.throws(() => registriesFor('app,nope'), /unknown set/);
});

test('labName accepts only plain registry addresses', () => {
  assert.equal(labName('@eased/segmented'), 'eased-segmented');
  for (const bad of ['eased/segmented', '@eased/../x', '@eased/a/b', 'https://x.dev/r/a.json', '', undefined]) {
    assert.throws(() => labName(bad), /not a registry address/);
  }
});

test('parseArgs reads query words and flags', () => {
  assert.deepEqual(parseArgs(['chat', 'composer', '--set', 'ai', '--limit', '3', '--json']), {
    query: 'chat composer', sets: 'ai', limit: 3, json: true, pull: undefined, listSets: false,
  });
  assert.equal(parseArgs(['--pull', '@coss/segmented-control']).pull, '@coss/segmented-control');
  assert.equal(parseArgs(['x', '--limit', 'zero']).limit, 5);
});

test('the shadcn CLI is pinned to an exact version', () => {
  assert.match(SHADCN, /^shadcn@\d+\.\d+\.\d+$/);
});
