import { test, expect, spyOn } from 'bun:test';

import pool from '../src/db/client';
import { app } from '../src/app';

test('db-status stays public and reports disconnected when the DB query fails, even with a session cookie', async () => {
  const spy = spyOn(pool, 'query').mockRejectedValue(new Error('db down') as never);
  try {
    const res = await app.handle(
      new Request('http://localhost/api/maintenance-control/db-status', {
        headers: { cookie: 'mc_session=fake-token' },
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ connected: false });
  } finally {
    spy.mockRestore();
  }
});
