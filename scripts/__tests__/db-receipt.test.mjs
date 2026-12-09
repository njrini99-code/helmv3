// See vitest.config.ts for why a file under scripts/__tests__/ must be named explicitly to run.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { migrationFiles, migrationFingerprint, pendingFromLedger } from '../db/receipt.mjs';

test('migrationFiles keeps timestamped .sql files in apply order', () => {
  assert.deepEqual(
    migrationFiles(['20261203090000_b.sql', 'HELD.md', '20261201090000_a.sql', 'notes.sql']),
    ['20261201090000_a.sql', '20261203090000_b.sql'],
  );
});

test('migrationFingerprint changes with any rename, edit or new file', () => {
  const base = [{ name: '20261201090000_a.sql', body: 'select 1;' }];
  const fp = migrationFingerprint(base);
  assert.equal(fp, migrationFingerprint([{ name: '20261201090000_a.sql', body: 'select 1;' }]));
  assert.notEqual(fp, migrationFingerprint([{ name: '20261201090000_b.sql', body: 'select 1;' }]));
  assert.notEqual(fp, migrationFingerprint([{ name: '20261201090000_a.sql', body: 'select 2;' }]));
  assert.notEqual(fp, migrationFingerprint([...base, { name: '20261202090000_c.sql', body: '' }]));
  // The separator keeps name/body boundaries from colliding.
  assert.notEqual(
    migrationFingerprint([{ name: 'ab', body: 'c' }]),
    migrationFingerprint([{ name: 'a', body: 'bc' }]),
  );
});

test('pendingFromLedger lists local versions the remote ledger lacks', () => {
  const doc = {
    migrations: [
      { local: '20261201090000', remote: '20261201090000' },
      { local: '20261203090000', remote: '' },
      { local: '', remote: '001' },
      { local: '20261202090000', remote: '' },
    ],
  };
  assert.deepEqual(pendingFromLedger(doc), ['20261202090000', '20261203090000']);
  assert.deepEqual(pendingFromLedger({}), []);
});
