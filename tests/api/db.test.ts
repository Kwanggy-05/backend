import { expect, test } from 'bun:test';

import { row, rows } from './support';
import { withTransaction } from '../../src/db/client';

const insert = `INSERT INTO app_settings (key, value) VALUES ('tx-test', '1'::jsonb)`;
const saved = async () => (await row(`SELECT count(*)::int AS n FROM app_settings WHERE key = 'tx-test'`)).n;

test('a transaction is undone when our own code throws, not only when SQL fails', async () => {
  const attempt = withTransaction(async (client) => {
    await client.query(insert);
    throw new Error('stop');
  });
  await expect(attempt).rejects.toThrow('stop');
  expect(await saved()).toBe(0);
});

test('a finished transaction is saved and returns its result', async () => {
  expect(await withTransaction(async (client) => (await client.query(insert)).rowCount)).toBe(1);
  expect(await saved()).toBe(1);
  await rows(`DELETE FROM app_settings WHERE key = 'tx-test'`);
});
