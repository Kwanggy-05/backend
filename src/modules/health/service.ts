import { checkDatabaseConnection } from '../../db/client';

export async function getDatabaseStatus() {
  return { connected: await checkDatabaseConnection() };
}
