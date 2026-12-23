import { Pool, type PoolClient } from 'pg';

import { env } from '../config/env';

const pool = new Pool({ ...env.database, connectionTimeoutMillis: 5000 });

// A lost connection is reported as an 'error' event, and one that nobody listens to stops the
// whole server. The pool replaces lost connections by itself, so noting it is enough.
const noteLostConnection = (err: Error) => console.error('Database connection lost:', err.message);
pool.on('error', noteLostConnection);

export default pool;

/** The pool, or the client of a running transaction. */
export type Queryable = Pick<PoolClient, 'query'>;

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[]
) {
  return pool.query<T>(text, params);
}

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  // The pool only listens while a connection is idle; during a transaction it is ours.
  client.on('error', noteLostConnection);
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    // If even this fails the connection is gone, and PostgreSQL has undone the work already.
    await client.query('ROLLBACK').catch(() => {
      broken = true;
    });
    throw err;
  } finally {
    client.off('error', noteLostConnection);
    client.release(broken);
  }
}
