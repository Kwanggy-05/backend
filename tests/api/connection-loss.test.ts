// What happens when the network or the database server drops out for a moment.
// Runs the real server in its own process, because the risk is that the process dies.
import { afterAll, beforeAll, expect, test } from 'bun:test';

import { call, rows, signedIn, type Session } from './support';

const PORT = '55433';
const url = `http://127.0.0.1:${PORT}`;
let server: ReturnType<typeof Bun.spawn>;
let user: Session;

const get = (path: string) => fetch(url + path, { headers: { cookie: user.cookie } });
const cutConnections = () =>
  rows(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()`);

beforeAll(async () => {
  user = await signedIn('L-USER', 'technician');
  server = Bun.spawn([process.execPath, 'src/index.ts'], {
    env: { ...process.env, PORT },
    stdout: 'ignore',
    stderr: 'ignore',
  });
  for (let i = 0; i < 100; i += 1) {
    if (await get('/api/auth/me').then((r) => r.ok, () => false)) return;
    await Bun.sleep(100);
  }
  throw new Error('The server did not start');
});

afterAll(async () => {
  server.kill();
  await server.exited;
});

test('the server survives losing idle connections and reconnects by itself', async () => {
  await Promise.all([get('/api/tickets'), get('/api/tickets')]);
  await cutConnections();
  await Bun.sleep(300);
  expect(server.exitCode).toBeNull();
  expect((await get('/api/tickets')).status).toBe(200);
});

test('losing the connection in the middle of saving fails that request only', async () => {
  const [ticket] = await rows(`SELECT ticket_no FROM tickets WHERE status = 'waiting' LIMIT 1`);
  // Holding the row makes the save wait inside its transaction, so the cut hits it there.
  const { default: pool } = await import('../../src/db/client');
  const holder = await pool.connect();
  holder.on('error', () => {});
  await holder.query('BEGIN');
  await holder.query(`SELECT 1 FROM tickets WHERE ticket_no = $1 FOR UPDATE`, [ticket.ticket_no]);
  const saving = fetch(`${url}/api/tickets/${ticket.ticket_no}/accept`, { method: 'POST', headers: { cookie: user.cookie } });
  await Bun.sleep(500);
  await cutConnections();
  holder.release(true);

  expect(await (await saving).json()).toEqual({ ok: false, error: 'รับงานไม่สำเร็จ' });
  await Bun.sleep(300);
  expect(server.exitCode).toBeNull();
  expect(await rows(`SELECT status::text AS status FROM tickets WHERE ticket_no = $1`, [ticket.ticket_no])).toEqual([{ status: 'waiting' }]);

  const again = await fetch(`${url}/api/tickets/${ticket.ticket_no}/accept`, { method: 'POST', headers: { cookie: user.cookie } });
  expect(await again.json()).toMatchObject({ ok: true, status: 'accepted' });
});

test('the signed-in user is still signed in afterwards', async () => {
  expect((await call(user, 'GET', '/api/auth/me')).status).toBe(200);
});
